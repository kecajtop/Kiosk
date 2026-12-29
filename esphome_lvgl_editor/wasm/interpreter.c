/*
 * Generyczny "interpreter" drzewa widgetów edytora LVGL na prawdziwe wywołania biblioteki
 * LVGL (skompilowanej do WebAssembly). Zamiast kompilować konkretny układ użytkownika do C
 * (co wymagałoby przebudowy WASM przy każdej edycji — za wolne na podgląd na żywo), ten
 * plik kompiluje się RAZ do jednego generycznego "silnika", który przy każdym wywołaniu
 * lv_preview_render() dostaje aktualny stan edytora jako JSON, czyści poprzednie drzewo
 * widgetów i buduje je od nowa, wywołując prawdziwe funkcje LVGL (lv_obj_create,
 * lv_label_create, lv_obj_set_style_bg_color, ...), po czym wymusza jedno, natychmiastowe
 * odświeżenie bufora ramki. JS odczytuje potem ten bufor i rysuje go na <canvas>.
 *
 * Zakres (v1): obj, label, button, bar, slider, switch, checkbox, arc, led, dropdown, line,
 * roller, textarea, spinbox, buttonmatrix — z najczęściej używanymi właściwościami
 * (pozycja/rozmiar/wyrównanie, kolory, obramowanie, zaokrąglenie, padding, czcionka,
 * tekst/wartość). To NIE jest pełne pokrycie schematu `lvgl:` ESPHome — rozszerzanie o
 * kolejne widgety/właściwości jest kolejnym, odrębnym krokiem.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <emscripten.h>
#include "lvgl.h"
#include "vendor/cJSON.h"

static lv_display_t *g_disp = NULL;
static uint8_t *g_draw_buf = NULL;
static int32_t g_width = 0;
static int32_t g_height = 0;

/* ---------------------------------------------------------------- pomocnicze: kolory/typy */

static lv_color_t hex_to_color(const char *hex) {
    if (!hex || hex[0] != '#') return lv_color_black();
    unsigned int r = 0, g = 0, b = 0;
    size_t len = strlen(hex);
    if (len >= 7) {
        sscanf(hex + 1, "%02x%02x%02x", &r, &g, &b);
    }
    return lv_color_make((uint8_t)r, (uint8_t)g, (uint8_t)b);
}

static const char *jstr(cJSON *node, const char *key, const char *fallback) {
    cJSON *v = cJSON_GetObjectItemCaseSensitive(node, key);
    if (cJSON_IsString(v) && v->valuestring) return v->valuestring;
    return fallback;
}

static int has_key(cJSON *node, const char *key) {
    cJSON *v = cJSON_GetObjectItemCaseSensitive(node, key);
    return v != NULL && !cJSON_IsNull(v);
}

static double jnum(cJSON *node, const char *key, double fallback) {
    cJSON *v = cJSON_GetObjectItemCaseSensitive(node, key);
    if (cJSON_IsNumber(v)) return v->valuedouble;
    return fallback;
}

static int jbool(cJSON *node, const char *key, int fallback) {
    cJSON *v = cJSON_GetObjectItemCaseSensitive(node, key);
    if (cJSON_IsBool(v)) return cJSON_IsTrue(v) ? 1 : 0;
    return fallback;
}

static lv_align_t parse_align(const char *s) {
    if (!s) return LV_ALIGN_DEFAULT;
    if (!strcmp(s, "CENTER")) return LV_ALIGN_CENTER;
    if (!strcmp(s, "TOP_LEFT")) return LV_ALIGN_TOP_LEFT;
    if (!strcmp(s, "TOP_MID")) return LV_ALIGN_TOP_MID;
    if (!strcmp(s, "TOP_RIGHT")) return LV_ALIGN_TOP_RIGHT;
    if (!strcmp(s, "BOTTOM_LEFT")) return LV_ALIGN_BOTTOM_LEFT;
    if (!strcmp(s, "BOTTOM_MID")) return LV_ALIGN_BOTTOM_MID;
    if (!strcmp(s, "BOTTOM_RIGHT")) return LV_ALIGN_BOTTOM_RIGHT;
    if (!strcmp(s, "LEFT_MID")) return LV_ALIGN_LEFT_MID;
    if (!strcmp(s, "RIGHT_MID")) return LV_ALIGN_RIGHT_MID;
    return LV_ALIGN_DEFAULT;
}

static const lv_font_t *font_for_size(int size) {
    switch (size) {
#if LV_FONT_MONTSERRAT_12
        case 12: return &lv_font_montserrat_12;
#endif
#if LV_FONT_MONTSERRAT_14
        case 14: return &lv_font_montserrat_14;
#endif
#if LV_FONT_MONTSERRAT_16
        case 16: return &lv_font_montserrat_16;
#endif
#if LV_FONT_MONTSERRAT_20
        case 20: return &lv_font_montserrat_20;
#endif
#if LV_FONT_MONTSERRAT_24
        case 24: return &lv_font_montserrat_24;
#endif
#if LV_FONT_MONTSERRAT_28
        case 28: return &lv_font_montserrat_28;
#endif
#if LV_FONT_MONTSERRAT_32
        case 32: return &lv_font_montserrat_32;
#endif
#if LV_FONT_MONTSERRAT_36
        case 36: return &lv_font_montserrat_36;
#endif
#if LV_FONT_MONTSERRAT_40
        case 40: return &lv_font_montserrat_40;
#endif
#if LV_FONT_MONTSERRAT_48
        case 48: return &lv_font_montserrat_48;
#endif
        default: return LV_FONT_DEFAULT;
    }
}

/* ------------------------------------------------------------ wspólne właściwości stylu */

static void apply_common_style(lv_obj_t *obj, cJSON *node) {
    if (has_key(node, "bg_color")) {
        lv_obj_set_style_bg_color(obj, hex_to_color(jstr(node, "bg_color", "#ffffff")), 0);
        lv_obj_set_style_bg_opa(obj, (int)jnum(node, "bg_opa", 255), 0);
    } else if (has_key(node, "bg_opa")) {
        lv_obj_set_style_bg_opa(obj, (int)jnum(node, "bg_opa", 255), 0);
    }
    if (has_key(node, "text_color")) {
        lv_obj_set_style_text_color(obj, hex_to_color(jstr(node, "text_color", "#000000")), 0);
    }
    if (has_key(node, "border_color") || has_key(node, "border_width")) {
        lv_obj_set_style_border_color(obj, hex_to_color(jstr(node, "border_color", "#555555")), 0);
        lv_obj_set_style_border_width(obj, (int)jnum(node, "border_width", 1), 0);
    }
    if (has_key(node, "radius")) {
        lv_obj_set_style_radius(obj, (int)jnum(node, "radius", 0), 0);
    }
    if (has_key(node, "pad_all")) {
        int p = (int)jnum(node, "pad_all", 0);
        lv_obj_set_style_pad_top(obj, p, 0);
        lv_obj_set_style_pad_bottom(obj, p, 0);
        lv_obj_set_style_pad_left(obj, p, 0);
        lv_obj_set_style_pad_right(obj, p, 0);
    }
    if (has_key(node, "pad_top")) lv_obj_set_style_pad_top(obj, (int)jnum(node, "pad_top", 0), 0);
    if (has_key(node, "pad_bottom")) lv_obj_set_style_pad_bottom(obj, (int)jnum(node, "pad_bottom", 0), 0);
    if (has_key(node, "pad_left")) lv_obj_set_style_pad_left(obj, (int)jnum(node, "pad_left", 0), 0);
    if (has_key(node, "pad_right")) lv_obj_set_style_pad_right(obj, (int)jnum(node, "pad_right", 0), 0);
    if (has_key(node, "text_font")) {
        lv_obj_set_style_text_font(obj, font_for_size((int)jnum(node, "text_font", 14)), 0);
    }

    if (has_key(node, "width")) {
        lv_obj_set_width(obj, (int)jnum(node, "width", LV_SIZE_CONTENT));
    }
    if (has_key(node, "height")) {
        lv_obj_set_height(obj, (int)jnum(node, "height", LV_SIZE_CONTENT));
    }

    const char *align = jstr(node, "align", NULL);
    lv_align_t a = parse_align(align);
    if (a != LV_ALIGN_DEFAULT) {
        lv_obj_align(obj, a, (int)jnum(node, "x", 0), (int)jnum(node, "y", 0));
    } else if (has_key(node, "x") || has_key(node, "y")) {
        lv_obj_set_pos(obj, (int)jnum(node, "x", 0), (int)jnum(node, "y", 0));
    }
}

static void build_node(lv_obj_t *parent, cJSON *node);

/* ------------------------------------------------------------------- widget `line`/`meter` */

static void free_pts_cb(lv_event_t *e) {
    free(lv_event_get_user_data(e));
}

/* Zamienia punkty [x,y] z JSON (tablica par liczb) na lv_point_precise_t[] i podpina do
   lv_line. Zwalnia bufor automatycznie przez LV_EVENT_DELETE przy czyszczeniu ekranu. */
static void set_line_points_from_json(lv_obj_t *line_obj, cJSON *points) {
    if (!cJSON_IsArray(points)) return;
    int n = cJSON_GetArraySize(points);
    if (n < 2) return;
    lv_point_precise_t *pts = (lv_point_precise_t *)malloc(sizeof(lv_point_precise_t) * (size_t)n);
    if (!pts) return;
    int i = 0;
    cJSON *p = NULL;
    cJSON_ArrayForEach(p, points) {
        if (i >= n) break;
        cJSON *px = cJSON_GetArrayItem(p, 0);
        cJSON *py = cJSON_GetArrayItem(p, 1);
        pts[i].x = (lv_value_precise_t)(cJSON_IsNumber(px) ? px->valuedouble : 0);
        pts[i].y = (lv_value_precise_t)(cJSON_IsNumber(py) ? py->valuedouble : 0);
        i++;
    }
    lv_line_set_points(line_obj, pts, n);
    lv_obj_add_event_cb(line_obj, free_pts_cb, LV_EVENT_DELETE, pts);
}

/* Kąt (w stopniach, konwencja LVGL: 0 = godzina 3, rośnie zgodnie z ruchem wskazówek
   zegara - ta sama konwencja co `rotation`/`angle_range` w lv_scale i lv_arc) dla danej
   wartości na skali o zakresie [range_from, range_to]. */
static double angle_for_value(double value, double range_from, double range_to,
                               double angle_range, double rotation) {
    double span = range_to - range_from;
    if (span == 0) span = 1;
    return rotation + (value - range_from) * angle_range / span;
}

/* lv_arc_set_angles()/lv_arc_set_bg_angles() chcą stopni w zakresie [0, 360) - rotation +
   angle_range (lub odwrócony zakres wartości) łatwo wychodzi poza ten zakres (np. 405 albo
   -20), więc normalizujemy zamiast liczyć na to, że LVGL zrobi to samo wewnętrznie. */
static uint32_t wrap360(double deg) {
    double r = fmod(deg, 360.0);
    if (r < 0) r += 360.0;
    return (uint32_t)r;
}

/* Jak jnum(), ale dodatkowo rozumie string w stylu "96%" (częste w realnych configach
   ESPHome dla radial_offset/length wskazówki, np. zegara analogowego) - procent liczony
   względem `base` (promień tarczy w px). Zwykła liczba nadal działa jak w jnum(). */
static double jnum_or_pct(cJSON *node, const char *key, double fallback, double base) {
    cJSON *v = cJSON_GetObjectItemCaseSensitive(node, key);
    if (cJSON_IsNumber(v)) return v->valuedouble;
    if (cJSON_IsString(v) && v->valuestring) {
        char *end = NULL;
        double pct = strtod(v->valuestring, &end);
        if (end && *end == '%') return base * pct / 100.0;
    }
    return fallback;
}

/* Pojedyncza wskazówka (wskaźnik typu `line:` w `meter.scales[].indicators`). Dwa sposoby
   pozycjonowania spotykane w realnych configach ESPHome:
   - `r_mod` (stare v1, nadal domyślne gdy nic innego nie podano): LVGL samo liczy odcinek
     OD ŚRODKA tarczy do promienia (promień_tarczy + r_mod) przez lv_scale_set_line_needle_value.
   - `radial_offset`/`length`: odcinek NIE dotykający środka (typowe dla krótkich wskazówek
     blisko brzegu, np. manometry pogodowe) - liczony ręcznie: koniec zewnętrzny w
     (promień - radial_offset), koniec wewnętrzny `length` pikseli bliżej środka. */
static void add_needle(lv_obj_t *sc, cJSON *n, double range_from, double range_to,
                        double angle_range, double rotation) {
    lv_obj_t *needle_line = lv_line_create(sc);
    lv_obj_set_style_line_width(needle_line, (int)jnum(n, "width", 3), 0);
    lv_obj_set_style_line_color(needle_line, hex_to_color(jstr(n, "color", "#000000")), 0);
    lv_obj_set_style_line_rounded(needle_line, jbool(n, "rounded", 1), 0);
    double value = jnum(n, "value", (range_from + range_to) / 2);

    lv_obj_update_layout(sc);
    int32_t w = lv_obj_get_width(sc);
    int32_t h = lv_obj_get_height(sc);
    double radius = (w < h ? w : h) / 2.0;
    double outer_r, inner_r;
    if (has_key(n, "radial_offset") || has_key(n, "length")) {
        double radial_offset = jnum_or_pct(n, "radial_offset", 0, radius);
        double length = jnum_or_pct(n, "length", radius * 0.8, radius);
        outer_r = radius - radial_offset;
        inner_r = outer_r - length;
    } else {
        /* Ręczne liczenie zamiast lv_scale_set_line_needle_value(): w LVGL 9.1.0 funkcja
           używa pojedynczego statycznego bufora punktów (bug #5906) i nadpisuje poprzednie
           wskazówki, a dla r_mod >= 0 interpretuje wartość jako absolutną długość w px. */
        double r_mod = jnum(n, "r_mod", -10);
        outer_r = radius + r_mod;
        inner_r = 0.0;
    }
    double angle = angle_for_value(value, range_from, range_to, angle_range, rotation);
    double rad = angle * M_PI / 180.0;
    double cx = w / 2.0, cy = h / 2.0;
    lv_point_precise_t *pts = (lv_point_precise_t *)malloc(sizeof(lv_point_precise_t) * 2);
    if (!pts) return;
    pts[0].x = (lv_value_precise_t)(cx + inner_r * cos(rad));
    pts[0].y = (lv_value_precise_t)(cy + inner_r * sin(rad));
    pts[1].x = (lv_value_precise_t)(cx + outer_r * cos(rad));
    pts[1].y = (lv_value_precise_t)(cy + outer_r * sin(rad));
    lv_line_set_points(needle_line, pts, 2);
    lv_obj_add_event_cb(needle_line, free_pts_cb, LV_EVENT_DELETE, pts);
}

/* Kolorowa sekcja tła tarczy (wskaźnik `arc:`, i uproszczony do jednego koloru `tick_style:`
   - patrz lvglPreviewSerializer.ts). Rysowana jako osobny lv_arc nałożony dokładnie na
   obszar skali: tło (LV_PART_MAIN) przezroczyste, a "wskaźnik" (LV_PART_INDICATOR)
   ustawiony na pełen zakres [a0,a1] przez lv_arc_set_angles (który - w odróżnieniu od
   zwykłego użycia lv_arc sterowanego wartością - pozwala wymusić dokładnie taki łuk,
   niezależnie od zakresu/wartości). */
static void add_arc_segment(lv_obj_t *sc, cJSON *a, double range_from, double range_to,
                             double angle_range, double rotation) {
    lv_obj_update_layout(sc);
    int32_t w = lv_obj_get_width(sc);
    int32_t h = lv_obj_get_height(sc);
    double sv = jnum(a, "start_value", range_from);
    double ev = jnum(a, "end_value", range_to);
    int aw = (int)jnum(a, "width", 4);
    double a0 = angle_for_value(sv, range_from, range_to, angle_range, rotation);
    double a1 = angle_for_value(ev, range_from, range_to, angle_range, rotation);
    if (a1 < a0) {
        double tmp = a0;
        a0 = a1;
        a1 = tmp;
    }
    uint32_t start_deg = (a1 - a0 >= 360.0) ? 0 : wrap360(a0);
    uint32_t end_deg = (a1 - a0 >= 360.0) ? 360 : wrap360(a1);

    lv_obj_t *arc_obj = lv_arc_create(sc);
    lv_obj_set_size(arc_obj, w, h);
    lv_obj_center(arc_obj);
    lv_obj_remove_style(arc_obj, NULL, LV_PART_KNOB);
    lv_obj_set_style_arc_opa(arc_obj, LV_OPA_TRANSP, LV_PART_MAIN);
    lv_obj_set_style_arc_width(arc_obj, aw, LV_PART_INDICATOR);
    lv_obj_set_style_arc_color(arc_obj, hex_to_color(jstr(a, "color", "#0000ff")), LV_PART_INDICATOR);
    lv_obj_set_style_arc_rounded(arc_obj, false, LV_PART_INDICATOR);
    lv_arc_set_bg_angles(arc_obj, start_deg, end_deg);
    lv_arc_set_angles(arc_obj, start_deg, end_deg);
    lv_obj_remove_flag(arc_obj, LV_OBJ_FLAG_CLICKABLE);
}

/* Buduje JEDNĄ skalę (jeden wpis `meter.scales[]`) na już utworzonym lv_scale (`sc`):
   zakres/kąty, podziałki (ticks), kolorowe sekcje tła (arcs) i wskazówki (needles). Jeden
   widget `meter` może mieć kilka takich skal nałożonych na siebie (patrz build_node, case
   "meter") - typowy przykład: osobna skala z widocznymi podziałkami co minutę i druga,
   "ukryta" (bez ticks) skala o zakresie 0..720 tylko do policzenia kąta wskazówki
   godzinowej z rozdzielczością minutową. */
static void build_meter_scale(lv_obj_t *sc, cJSON *scale) {
    double range_from = jnum(scale, "range_from", 0);
    double range_to = jnum(scale, "range_to", 100);
    double angle_range = jnum(scale, "angle_range", 270);
    double rotation = jnum(scale, "rotation", 135);
    lv_scale_set_range(sc, (int)range_from, (int)range_to);
    lv_scale_set_angle_range(sc, (uint32_t)angle_range);
    lv_scale_set_rotation(sc, (int)rotation);

    cJSON *ticks = cJSON_GetObjectItemCaseSensitive(scale, "ticks");
    if (ticks) {
        int count = (int)jnum(ticks, "count", 11);
        lv_scale_set_total_tick_count(sc, (uint32_t)(count > 0 ? count : 11));
        lv_obj_set_style_line_width(sc, (int)jnum(ticks, "width", 1), LV_PART_ITEMS);
        lv_obj_set_style_length(sc, (int)jnum(ticks, "length", 8), LV_PART_ITEMS);
        lv_obj_set_style_line_color(sc, hex_to_color(jstr(ticks, "color", "#000000")), LV_PART_ITEMS);

        cJSON *major = cJSON_GetObjectItemCaseSensitive(ticks, "major");
        if (major) {
            int stride = (int)jnum(major, "stride", 5);
            lv_scale_set_major_tick_every(sc, (uint32_t)(stride > 0 ? stride : 5));
            lv_obj_set_style_line_width(sc, (int)jnum(major, "width", 2), LV_PART_INDICATOR);
            lv_obj_set_style_length(sc, (int)jnum(major, "length", 12), LV_PART_INDICATOR);
            lv_obj_set_style_line_color(sc, hex_to_color(jstr(major, "color", "#000000")), LV_PART_INDICATOR);
            lv_scale_set_label_show(sc, true);
        } else {
            /* lv_scale domyślnie POKAZUJE liczbowe etykiety na "dużych" podziałkach
               (LV_SCALE_LABEL_ENABLED_DEFAULT=1 w LVGL) nawet bez wywołania
               lv_scale_set_label_show() - bez tego jawnego wyłączenia skala z samymi
               "zwykłymi" podziałkami (bez `major`) i tak rysowała niechciane liczby. */
            lv_scale_set_label_show(sc, false);
        }
    } else {
        /* Skala BEZ `ticks` w JSON (patrz lvglPreviewSerializer.ts) to "pomocnicza" skala
           użyta tylko do policzenia kąta wskazówki w innej rozdzielczości (np. zegar:
           druga skala 0..720 tylko dla wskazówki godzinowej) - nie ma reprezentować
           niczego widocznego. lv_scale mimo to domyślnie rysuje 11 podziałek Z LICZBAMI
           (te same domyślne wartości co wyżej) - bez jawnego wyłączenia, taka "niewidzialna"
           skala zasłaniała właściwą tarczę losowymi liczbami ze swojego zakresu. */
        lv_scale_set_label_show(sc, false);
        lv_obj_set_style_line_opa(sc, LV_OPA_TRANSP, LV_PART_ITEMS);
        lv_obj_set_style_line_opa(sc, LV_OPA_TRANSP, LV_PART_INDICATOR);
    }

    cJSON *arcs = cJSON_GetObjectItemCaseSensitive(scale, "arcs");
    if (cJSON_IsArray(arcs)) {
        cJSON *a = NULL;
        cJSON_ArrayForEach(a, arcs) {
            add_arc_segment(sc, a, range_from, range_to, angle_range, rotation);
        }
    }

    cJSON *needles = cJSON_GetObjectItemCaseSensitive(scale, "needles");
    if (cJSON_IsArray(needles)) {
        cJSON *n = NULL;
        cJSON_ArrayForEach(n, needles) {
            add_needle(sc, n, range_from, range_to, angle_range, rotation);
        }
    }
}

static void build_children(lv_obj_t *obj, cJSON *node) {
    cJSON *children = cJSON_GetObjectItemCaseSensitive(node, "children");
    if (cJSON_IsArray(children)) {
        cJSON *child = NULL;
        cJSON_ArrayForEach(child, children) {
            build_node(obj, child);
        }
    }
}

static void build_node(lv_obj_t *parent, cJSON *node) {
    const char *type = jstr(node, "type", "obj");
    lv_obj_t *obj = NULL;

    if (!strcmp(type, "label")) {
        obj = lv_label_create(parent);
        lv_label_set_text(obj, jstr(node, "text", ""));
    } else if (!strcmp(type, "button")) {
        obj = lv_button_create(parent);
        const char *text = jstr(node, "text", NULL);
        if (text) {
            lv_obj_t *lbl = lv_label_create(obj);
            lv_label_set_text(lbl, text);
            lv_obj_center(lbl);
        }
    } else if (!strcmp(type, "bar")) {
        obj = lv_bar_create(parent);
        lv_bar_set_range(obj, (int)jnum(node, "min", 0), (int)jnum(node, "max", 100));
        lv_bar_set_value(obj, (int)jnum(node, "value", 0), LV_ANIM_OFF);
    } else if (!strcmp(type, "slider")) {
        obj = lv_slider_create(parent);
        lv_slider_set_range(obj, (int)jnum(node, "min", 0), (int)jnum(node, "max", 100));
        lv_slider_set_value(obj, (int)jnum(node, "value", 0), LV_ANIM_OFF);
    } else if (!strcmp(type, "switch")) {
        obj = lv_switch_create(parent);
        if (jbool(node, "checked", 0)) lv_obj_add_state(obj, LV_STATE_CHECKED);
    } else if (!strcmp(type, "checkbox")) {
        obj = lv_checkbox_create(parent);
        lv_checkbox_set_text(obj, jstr(node, "text", ""));
        if (jbool(node, "checked", 0)) lv_obj_add_state(obj, LV_STATE_CHECKED);
    } else if (!strcmp(type, "arc")) {
        obj = lv_arc_create(parent);
        lv_arc_set_range(obj, (int)jnum(node, "min", 0), (int)jnum(node, "max", 100));
        lv_arc_set_value(obj, (int)jnum(node, "value", 0));
    } else if (!strcmp(type, "led")) {
        obj = lv_led_create(parent);
        lv_led_set_color(obj, hex_to_color(jstr(node, "bg_color", "#ff0000")));
        lv_led_set_brightness(obj, jbool(node, "checked", 1) ? 255 : 80);
    } else if (!strcmp(type, "dropdown")) {
        obj = lv_dropdown_create(parent);
        lv_dropdown_set_options(obj, jstr(node, "options", "Opcja 1\nOpcja 2"));
    } else if (!strcmp(type, "roller")) {
        obj = lv_roller_create(parent);
        lv_roller_set_options(obj, jstr(node, "options", "Opcja 1\nOpcja 2"), LV_ROLLER_MODE_NORMAL);
    } else if (!strcmp(type, "textarea")) {
        obj = lv_textarea_create(parent);
        lv_textarea_set_text(obj, jstr(node, "text", ""));
    } else if (!strcmp(type, "spinbox")) {
        obj = lv_spinbox_create(parent);
    } else if (!strcmp(type, "buttonmatrix")) {
        obj = lv_buttonmatrix_create(parent);
    } else if (!strcmp(type, "line")) {
        /* Błąd v1: ten widget był tylko pustym lv_line_create() bez żadnych punktów - w
           realnym LVGL widget `line` był niewidoczny. Patrz też lvglPreviewSerializer.ts
           (tam ten sam widget w ogóle nie trafiał do PreviewNode - drugi, niezależny
           wariant tego samego błędu). */
        obj = lv_line_create(parent);
        lv_obj_set_style_line_width(obj, (int)jnum(node, "line_width", 2), 0);
        lv_obj_set_style_line_color(obj, hex_to_color(jstr(node, "line_color", "#000000")), 0);
        lv_obj_set_style_line_rounded(obj, jbool(node, "line_rounded", 0), 0);
        set_line_points_from_json(obj, cJSON_GetObjectItemCaseSensitive(node, "points"));
    } else if (!strcmp(type, "meter")) {
        /* LVGL v9 usunęło lv_meter - ESPHome samo tłumaczy `meter:` na lv_scale pod spodem,
           więc tutaj robimy to samo. v2: `scales[]` (patrz lvglPreviewSerializer.ts) może mieć
           WIĘCEJ NIŻ JEDNĄ skalę nałożoną na ten sam widget - np. jedna "widoczna" skala z
           podziałkami i druga, bez podziałek, tylko do policzenia kąta wskazówki w innej
           rozdzielczości (typowy przykład: analogowy zegar, gdzie wskazówka godzinowa liczy
           kąt z zakresu 0..720, żeby płynnie przesuwać się między pełnymi godzinami).
           Dla najczęstszego przypadku (jedna skala) budujemy dokładnie jak w v1 - bezpośrednio
           jako lv_scale, bez dodatkowego kontenera, żeby nie zmieniać wyglądu istniejących,
           prostszych konfiguracji (domyślny lv_obj ma inny styl tła/obramowania niż lv_scale). */
        cJSON *scales = cJSON_GetObjectItemCaseSensitive(node, "scales");
        int n_scales = cJSON_IsArray(scales) ? cJSON_GetArraySize(scales) : 0;
        /* add_needle()/add_arc_segment() czytają bieżący lv_obj_get_width/height() skali,
           żeby policzyć promień tarczy (dla radial_offset/length i dla rozmiaru kolorowych
           łuków) - muszą więc widzieć DOCELOWY rozmiar widgetu JUŻ TERAZ, a nie dopiero po
           apply_common_style() na końcu build_node() (ten ustawia rozmiar na `obj`, czyli dla
           >1 skali na kontenerze, a nie na poszczególnych lv_scale - za późno i nie tam). */
        int cw = (int)jnum(node, "width", 100);
        int ch = (int)jnum(node, "height", 100);

        if (n_scales <= 1) {
            obj = lv_scale_create(parent);
            lv_scale_set_mode(obj, LV_SCALE_MODE_ROUND_INNER);
            lv_obj_set_size(obj, cw, ch);
            if (n_scales == 1) {
                build_meter_scale(obj, cJSON_GetArrayItem(scales, 0));
            }
        } else {
            obj = lv_obj_create(parent);
            lv_obj_set_style_bg_opa(obj, LV_OPA_TRANSP, 0);
            lv_obj_set_style_border_width(obj, 0, 0);
            lv_obj_set_style_pad_all(obj, 0, 0);
            lv_obj_set_size(obj, cw, ch);
            cJSON *sc_json = NULL;
            cJSON_ArrayForEach(sc_json, scales) {
                lv_obj_t *sc = lv_scale_create(obj);
                lv_scale_set_mode(sc, LV_SCALE_MODE_ROUND_INNER);
                lv_obj_set_size(sc, cw, ch);
                lv_obj_center(sc);
                lv_obj_set_style_bg_opa(sc, LV_OPA_TRANSP, 0);
                lv_obj_set_style_border_width(sc, 0, 0);
                build_meter_scale(sc, sc_json);
            }
        }
    } else {
        obj = lv_obj_create(parent);
    }

    apply_common_style(obj, node);
    if (!strcmp(type, "obj")) {
        build_children(obj, node);
    }
}

/* -------------------------------------------------------------------------- API dla JS */

/*
 * LVGL czeka, aż sterownik wyświetlacza "potwierdzi" skopiowanie ramki na ekran
 * (lv_display_flush_ready) zanim zacznie kolejne odświeżenie - na prawdziwym
 * sprzęcie to potwierdzenie przychodzi z przerwania DMA po zakończeniu transferu.
 * Tutaj nie ma żadnego transferu - bufor czytamy wprost z pamięci WASM w JS - więc
 * potwierdzamy natychmiast. Bez tego pierwsze lv_refr_now() działa (nic wcześniej
 * nie czekało), ale KAŻDE następne wywołanie lv_preview_render() wisi w nieskończoność
 * w lv_refr_now()/lv_timer_handler(), czekając na potwierdzenie flusha, które nigdy
 * nie przychodzi (flush_cb był NULL - żadna funkcja go nie wołała).
 */
static void flush_cb(lv_display_t *disp, const lv_area_t *area, uint8_t *px_map) {
    (void)area;
    (void)px_map;
    lv_display_flush_ready(disp);
}

EMSCRIPTEN_KEEPALIVE
void lv_preview_init(int32_t width, int32_t height) {
    static int lvgl_inited = 0;
    if (width <= 0 || height <= 0) return;

    if (!lvgl_inited) {
        lv_init();
        lvgl_inited = 1;
    }

    if (g_disp) {
        lv_display_delete(g_disp);
        g_disp = NULL;
    }
    if (g_draw_buf) {
        free(g_draw_buf);
        g_draw_buf = NULL;
    }

    size_t buf_size = (size_t)width * (size_t)height * 4; /* LV_COLOR_DEPTH 32 -> 4 B/px */
    g_draw_buf = (uint8_t *)malloc(buf_size);
    if (!g_draw_buf) {
        g_width = 0;
        g_height = 0;
        return;
    }

    g_width = width;
    g_height = height;
    g_disp = lv_display_create(width, height);
    lv_display_set_buffers(g_disp, g_draw_buf, NULL, (uint32_t)buf_size, LV_DISPLAY_RENDER_MODE_FULL);
    /* Brak prawdziwego ekranu - nic nie trzeba "wysyłać" przy flush, bufor czytamy wprost z WASM -
       ale flush_cb MUSI istnieć i wołać lv_display_flush_ready(), patrz komentarz przy flush_cb. */
    lv_display_set_flush_cb(g_disp, flush_cb);
    lv_display_set_default(g_disp);
}

EMSCRIPTEN_KEEPALIVE
uint8_t *lv_preview_get_buffer(void) {
    return g_draw_buf;
}

EMSCRIPTEN_KEEPALIVE
int32_t lv_preview_get_buffer_size(void) {
    return (int32_t)((size_t)g_width * (size_t)g_height * 4);
}

EMSCRIPTEN_KEEPALIVE
void lv_preview_render(const char *json) {
    if (!g_disp) return;

    lv_obj_t *scr = lv_screen_active();
    lv_obj_clean(scr);

    cJSON *root = cJSON_Parse(json);
    if (!root) return;

    const char *screen_bg = jstr(root, "screen_bg_color", "#ffffff");
    lv_obj_set_style_bg_color(scr, hex_to_color(screen_bg), 0);
    lv_obj_set_style_bg_opa(scr, 255, 0);
    lv_obj_set_style_pad_all(scr, 0, 0);
    lv_obj_set_style_border_width(scr, 0, 0);
    lv_obj_set_style_radius(scr, 0, 0);

    cJSON *widgets = cJSON_GetObjectItemCaseSensitive(root, "widgets");
    if (cJSON_IsArray(widgets)) {
        cJSON *w = NULL;
        cJSON_ArrayForEach(w, widgets) {
            build_node(scr, w);
        }
    }

    cJSON_Delete(root);

    lv_tick_inc(16);
    lv_timer_handler();
    lv_refr_now(g_disp);
}
