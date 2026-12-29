export type ExampleGroup =
  | 'Cookbook ESPHome'
  | 'Układy (Layouts)'
  | 'Widgety (esphome.io)';

export interface OfficialExample {
  id: string;
  group: ExampleGroup;
  label: string;
  width: number;
  height: number;
  sourceUrl?: string;
  yaml: string;
}

export const EXAMPLE_GROUPS: ExampleGroup[] = [
  'Cookbook ESPHome',
  'Układy (Layouts)',
  'Widgety (esphome.io)',
];

export const OFFICIAL_ESPHOME_EXAMPLES: OfficialExample[] = [
  // =========================================================================
  // 1. COOKBOOK ESPHOME (https://esphome.io/cookbook/lvgl/)
  // =========================================================================
  {
    id: 'analog_clock',
    group: 'Cookbook ESPHome',
    label: 'Zegar analogowy (meter + unscii_8 + script)',
    width: 240,
    height: 240,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `lvgl:
  style_definitions:
    - id: date_style
      text_font: unscii_8
      align: center
      text_color: 0x000000
      bg_opa: 60%
      radius: 4
      pad_all: 2
  pages:
    - id: clock_page
      widgets:
        - obj:
            height: SIZE_CONTENT
            width: 240
            align: CENTER
            pad_all: 0
            border_width: 0
            bg_color: 0xFFFFFF
            widgets:
              - meter:
                  height: 220
                  width: 220
                  align: CENTER
                  bg_opa: TRANSP
                  border_width: 0
                  text_color: 0x000000
                  scales:
                    - range_from: 0
                      range_to: 60
                      angle_range: 360
                      rotation: 270
                      ticks:
                        width: 1
                        count: 61
                        length: 10
                        color: 0x000000
                      indicators:
                        - line:
                            id: minute_hand
                            width: 3
                            color: 0xa6a6a6
                            length: 96%
                            value: 0
                    - range_from: 1
                      range_to: 12
                      angle_range: 330
                      rotation: 300
                      ticks:
                        width: 1
                        count: 12
                        length: 1
                        major:
                          stride: 1
                          width: 4
                          length: 10
                          color: 0xC0C0C0
                          label_gap: 12
                    - range_from: 0
                      range_to: 720
                      angle_range: 360
                      rotation: 270
                      indicators:
                        - line:
                            id: hour_hand
                            width: 5
                            color: 0xa6a6a6
                            length: 70%
                            value: 0
              - label:
                  styles: date_style
                  id: day_label
                  y: -30
              - label:
                  id: date_label
                  styles: date_style
                  y: 30

time:
  - platform: homeassistant
    id: time_comp
    on_time_sync:
      - script.execute: time_update
    on_time:
      - minutes: '*'
        seconds: 0
        then:
          - script.execute: time_update

script:
  - id: time_update
    then:
      - lvgl.indicator.update:
          id: minute_hand
          value: !lambda |-
            return id(time_comp).now().minute;
      - lvgl.indicator.update:
          id: hour_hand
          value: !lambda |-
            auto now = id(time_comp).now();
            return std::fmod(now.hour, 12) * 60 + now.minute;
      - lvgl.label.update:
          id: date_label
          text: !lambda |-
            static const char * const mon_names[] = {"JAN", "FEB", "MAR", "APR", "MAY", "JUN",
                                                     "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"};
            static char date_buf[8];
            auto now = id(time_comp).now();
            snprintf(date_buf, sizeof(date_buf), "%s %2d", mon_names[now.month-1], now.day_of_month);
            return date_buf;
      - lvgl.label.update:
          id: day_label
          text: !lambda |-
            static const char * const day_names[] = {"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"};
            return day_names[id(time_comp).now().day_of_week - 1];
`,
  },
  {
    id: 'weather_forecast',
    group: 'Cookbook ESPHome',
    label: 'Prognoza pogody (GRID + ikony MDI 100px)',
    width: 240,
    height: 280,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `font:
  - file: "fonts/materialdesignicons-webfont.ttf"
    id: icons_100
    size: 100
    bpp: 4
    glyphs: [
      "\\U000F0594",
      "\\U000F0590",
      "\\U000F0F2F",
      "\\U000F0591",
      "\\U000F0592",
      "\\U000F0593",
      "\\U000F067E",
      "\\U000F0595",
      "\\U000F0596",
      "\\U000F0597",
      "\\U000F0598",
      "\\U000F067F",
      "\\U000F0599",
      "\\U000F059D",
      "\\U000F059E",
      "\\U000F14E4",
    ]

lvgl:
  pages:
    - id: weather_forecast
      widgets:
        - obj:
            align: CENTER
            width: 228
            height: 250
            pad_all: 10
            layout:
              pad_column: 0
              type: GRID
              grid_rows: [FR(48), FR(13), FR(13), FR(13), FR(13)]
              grid_columns: [FR(10), FR(40), FR(40), FR(10)]
            widgets:
              - label:
                  text: "\\U000F0597"
                  id: lbl_weather_forecast_condition_icon
                  text_font: icons_100
                  text_align: CENTER
                  grid_cell_row_pos: 0
                  grid_cell_column_pos: 0
                  grid_cell_column_span: 2
                  grid_cell_x_align: CENTER
                  grid_cell_y_align: START
              - label:
                  text: "Rainy"
                  id: lbl_weather_forecast_condition_name
                  text_align: CENTER
                  text_font: montserrat_22
                  grid_cell_row_pos: 0
                  grid_cell_column_pos: 2
                  grid_cell_column_span: 2
                  grid_cell_x_align: STRETCH
                  grid_cell_y_align: CENTER
              - label:
                  text: "Feels like:"
                  grid_cell_row_pos: 1
                  grid_cell_column_pos: 1
              - label:
                  text: "21.7 °C"
                  id: lbl_weather_forecast_tempap
                  text_align: RIGHT
                  grid_cell_row_pos: 1
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Maximum:"
                  grid_cell_row_pos: 2
                  grid_cell_column_pos: 1
              - label:
                  text: "21.9 °C"
                  id: lbl_weather_forecast_temphi
                  text_align: RIGHT
                  grid_cell_row_pos: 2
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Minimum:"
                  grid_cell_row_pos: 3
                  grid_cell_column_pos: 1
              - label:
                  text: "15.3 °C"
                  id: lbl_weather_forecast_templo
                  text_align: RIGHT
                  grid_cell_row_pos: 3
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
              - label:
                  text: "Now:"
                  grid_cell_row_pos: 4
                  grid_cell_column_pos: 1
              - label:
                  text: "22.9 °C"
                  id: lbl_weather_outdnoor_now
                  text_align: RIGHT
                  grid_cell_row_pos: 4
                  grid_cell_column_pos: 2
                  grid_cell_x_align: STRETCH
`,
  },
  {
    id: 'weather_barometer',
    group: 'Cookbook ESPHome',
    label: 'Barometr pogodowy (meter + 2 łuki arc)',
    width: 240,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#meter',
    yaml: `lvgl:
  bg_color: 0x111827
  pages:
    - id: barometer_page
      bg_color: 0x111827
      widgets:
        - meter:
            id: pressure_meter
            align: CENTER
            width: 224
            height: 224
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 2
            text_color: 0xe2e8f0
            text_font: montserrat_12
            scales:
              - range_from: 960
                range_to: 1050
                angle_range: 270
                rotation: 135
                ticks:
                  count: 46
                  width: 1
                  length: 8
                  color: 0x64748b
                  major:
                    stride: 5
                    width: 2
                    length: 13
                    color: 0xf8fafc
                    label_gap: 12
                indicators:
                  - arc:
                      start_value: 960
                      end_value: 995
                      width: 6
                      color: 0x3b82f6
                      r_mod: 0
                  - arc:
                      start_value: 995
                      end_value: 1020
                      width: 6
                      color: 0x22c55e
                      r_mod: 0
                  - arc:
                      start_value: 1020
                      end_value: 1050
                      width: 6
                      color: 0xf59e0b
                      r_mod: 0
                  - line:
                      id: pressure_needle
                      value: 1013
                      width: 4
                      color: 0xef4444
                      r_mod: -14
                      rounded: true
        - label:
            text: "1013 hPa"
            align: BOTTOM_MID
            y: -28
            text_color: 0xf8fafc
            text_font: montserrat_18
        - label:
            text: "CIŚNIENIE"
            align: BOTTOM_MID
            y: -12
            text_color: 0x94a3b8
            text_font: montserrat_10
`,
  },
  {
    id: 'light_control',
    group: 'Cookbook ESPHome',
    label: 'Sterowanie oświetleniem (switch + slider + sceny)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `font:
  - file: "fonts/materialdesignicons-webfont.ttf"
    id: mdi_28
    size: 28
    bpp: 4
    glyphs: ["\\U000F0335", "\\U000F06E8", "\\U000F0599", "\\U000F0594"]

lvgl:
  bg_color: 0x0f172a
  pages:
    - id: light_page
      bg_color: 0x0f172a
      pad_all: 12
      layout:
        type: FLEX
        flex_flow: COLUMN
        flex_align_main: SPACE_BETWEEN
        pad_row: 10
      widgets:
        - obj:
            width: 100%
            height: 62
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 12
            pad_hor: 14
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - obj:
                  bg_opa: TRANSP
                  border_width: 0
                  pad_all: 0
                  width: SIZE_CONTENT
                  height: SIZE_CONTENT
                  layout:
                    type: FLEX
                    flex_flow: ROW
                    flex_align_cross: CENTER
                    pad_column: 10
                  widgets:
                    - label:
                        text: "\\U000F0335"
                        text_font: mdi_28
                        text_color: 0xfacc15
                    - label:
                        text: "Lampa Salon"
                        text_color: 0xf8fafc
                        text_font: montserrat_18
              - switch:
                  id: local_light_switch
                  state:
                    checked: true
                  indicator:
                    checked:
                      bg_color: 0xf59e0b
        - obj:
            width: 100%
            height: 76
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 12
            pad_all: 12
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - obj:
                  width: 100%
                  height: SIZE_CONTENT
                  bg_opa: TRANSP
                  border_width: 0
                  pad_all: 0
                  layout:
                    type: FLEX
                    flex_flow: ROW
                    flex_align_main: SPACE_BETWEEN
                  widgets:
                    - label:
                        text: "Jasność"
                        text_color: 0x94a3b8
                        text_font: montserrat_14
                    - label:
                        id: brightness_label
                        text: "75%"
                        text_color: 0xfacc15
                        text_font: montserrat_14
              - slider:
                  id: brightness_slider
                  width: 100%
                  height: 14
                  min_value: 0
                  max_value: 100
                  value: 75
                  bg_color: 0x334155
                  indicator:
                    bg_color: 0xf59e0b
                  knob:
                    bg_color: 0xfef08a
        - obj:
            width: 100%
            height: 54
            bg_opa: TRANSP
            border_width: 0
            pad_all: 0
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              pad_column: 8
            widgets:
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0x2563eb
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "Dzień"
                        text_color: 0xffffff
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0xd97706
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "Relaks"
                        text_color: 0xffffff
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0x334155
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "Noc"
                        text_color: 0xe2e8f0
`,
  },
  {
    id: 'thermostat',
    group: 'Cookbook ESPHome',
    label: 'Termostat / Klimat (arc półokrągły + spinbox)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: thermostat_page
      bg_color: 0x0f172a
      pad_all: 12
      widgets:
        - label:
            id: title_lbl
            text: "SALON · TERMOSTAT"
            align: TOP_MID
            y: 2
            text_color: 0x94a3b8
            text_font: montserrat_14
        - arc:
            id: temp_arc
            align: CENTER
            y: -14
            width: 220
            height: 110
            start_angle: 180
            end_angle: 360
            min_value: 15
            max_value: 30
            value: 22
            arc_width: 16
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xf97316
              arc_width: 16
            knob:
              bg_color: 0xffffff
            widgets:
              - label:
                  text: "22.5°C"
                  align: BOTTOM_MID
                  y: -12
                  text_color: 0xf8fafc
                  text_font: montserrat_32
        - obj:
            align: BOTTOM_MID
            width: 100%
            height: 62
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 12
            pad_all: 8
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - spinbox:
                  id: target_spinbox
                  width: 112
                  height: 40
                  value: 225
                  digits: 3
                  decimal_places: 1
                  selected_digit: 1
                  bg_color: 0x0f172a
                  border_color: 0x334155
                  text_color: 0x38bdf8
              - label:
                  text: "Grzanie"
                  text_color: 0xe2e8f0
                  text_font: montserrat_14
              - switch:
                  id: heat_switch
                  state:
                    checked: true
                  indicator:
                    checked:
                      bg_color: 0x22c55e
`,
  },
  {
    id: 'media_player',
    group: 'Cookbook ESPHome',
    label: 'Odtwarzacz multimedialny (MDI + głośność)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `font:
  - file: "fonts/materialdesignicons-webfont.ttf"
    id: mdi_media
    size: 26
    bpp: 4
    glyphs: ["\\U000F04AE", "\\U000F040A", "\\U000F03E4", "\\U000F04AD", "\\U000F057E"]

lvgl:
  bg_color: 0x111827
  pages:
    - id: media_page
      bg_color: 0x111827
      pad_all: 14
      layout:
        type: FLEX
        flex_flow: COLUMN
        flex_align_main: SPACE_BETWEEN
      widgets:
        - obj:
            width: 100%
            height: SIZE_CONTENT
            bg_opa: TRANSP
            border_width: 0
            pad_all: 0
            layout:
              type: FLEX
              flex_flow: COLUMN
              pad_row: 4
            widgets:
              - label:
                  text: "SPOTIFY · SALON"
                  text_color: 0x22c55e
                  text_font: montserrat_12
              - label:
                  text: "Midnight City"
                  text_color: 0xf8fafc
                  text_font: montserrat_22
              - label:
                  text: "M83 — Hurry Up, We're Dreaming"
                  text_color: 0x94a3b8
                  text_font: montserrat_14
        - bar:
            width: 100%
            height: 8
            value: 62
            bg_color: 0x1f2937
            indicator:
              bg_color: 0x22c55e
        - obj:
            width: 100%
            height: 56
            bg_opa: TRANSP
            border_width: 0
            pad_all: 0
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_EVENLY
              flex_align_cross: CENTER
            widgets:
              - button:
                  width: 56
                  height: 46
                  radius: 23
                  bg_color: 0x1f2937
                  widgets:
                    - label:
                        align: CENTER
                        text: "\\U000F04AE"
                        text_font: mdi_media
                        text_color: 0xf8fafc
              - button:
                  width: 68
                  height: 52
                  radius: 26
                  bg_color: 0x22c55e
                  widgets:
                    - label:
                        align: CENTER
                        text: "\\U000F03E4"
                        text_font: mdi_media
                        text_color: 0x052e16
              - button:
                  width: 56
                  height: 46
                  radius: 23
                  bg_color: 0x1f2937
                  widgets:
                    - label:
                        align: CENTER
                        text: "\\U000F04AD"
                        text_font: mdi_media
                        text_color: 0xf8fafc
        - obj:
            width: 100%
            height: 36
            bg_color: 0x1f2937
            border_width: 0
            radius: 10
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
              pad_column: 10
            widgets:
              - label:
                  text: "\\U000F057E"
                  text_font: mdi_media
                  text_color: 0x94a3b8
              - slider:
                  id: media_volume
                  flex_grow: 1
                  height: 12
                  value: 45
                  bg_color: 0x374151
                  indicator:
                    bg_color: 0x38bdf8
                  knob:
                    bg_color: 0xffffff
`,
  },
  {
    id: 'page_nav_footer',
    group: 'Cookbook ESPHome',
    label: 'Panel wielostronicowy + top_layer (3 strony)',
    width: 480,
    height: 320,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `font:
  - file: "fonts/materialdesignicons-webfont.ttf"
    id: mdi_bar
    size: 18
    bpp: 4
    glyphs: ["\\U000F05A9", "\\U000F0079", "\\U000F02DC", "\\U000F050F", "\\U000F0493"]

lvgl:
  bg_color: 0x0b1120
  top_layer:
    widgets:
      - obj:
          align: TOP_MID
          width: 100%
          height: 36
          bg_color: 0x111827
          border_color: 0x1f2937
          border_width: 1
          border_side: BOTTOM
          radius: 0
          pad_hor: 14
          layout:
            type: FLEX
            flex_flow: ROW
            flex_align_main: SPACE_BETWEEN
            flex_align_cross: CENTER
          widgets:
            - label:
                text: "ESPHome Panel · Top Layer"
                text_color: 0xe2e8f0
                text_font: montserrat_14
            - obj:
                width: SIZE_CONTENT
                height: SIZE_CONTENT
                bg_opa: TRANSP
                border_width: 0
                pad_all: 0
                layout:
                  type: FLEX
                  flex_flow: ROW
                  flex_align_cross: CENTER
                  pad_column: 10
                widgets:
                  - label:
                      text: "\\U000F05A9"
                      text_font: mdi_bar
                      text_color: 0x22c55e
                  - label:
                      text: "\\U000F0079"
                      text_font: mdi_bar
                      text_color: 0x38bdf8
                  - label:
                      text: "19:45"
                      text_color: 0x94a3b8
                      text_font: montserrat_14
      - buttonmatrix:
          id: nav_footer
          align: BOTTOM_MID
          width: 100%
          height: 46
          bg_color: 0x111827
          border_color: 0x1f2937
          border_width: 1
          border_side: TOP
          radius: 0
          pad_all: 5
          pad_column: 8
          items:
            bg_color: 0x1e293b
            text_color: 0xe2e8f0
            radius: 6
            border_width: 0
          rows:
            - buttons:
                - id: nav_prev
                  text: "‹ Poprzednia"
                  on_click:
                    - lvgl.page.previous:
                - id: nav_home
                  text: "Start"
                  on_click:
                    - lvgl.page.show: home_page
                - id: nav_next
                  text: "Następna ›"
                  on_click:
                    - lvgl.page.next:
  pages:
    - id: home_page
      bg_color: 0x0b1120
      pad_top: 46
      pad_bottom: 56
      pad_hor: 14
      layout:
        type: GRID
        grid_columns: [FR(1), FR(1)]
        grid_rows: [FR(1), FR(1)]
        grid_cell_x_align: STRETCH
        grid_cell_y_align: STRETCH
        pad_row: 10
        pad_column: 10
      widgets:
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 0
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 10
            pad_all: 12
            widgets:
              - label:
                  text: "Temperatura Salon"
                  text_color: 0x94a3b8
                  text_font: montserrat_12
              - label:
                  align: BOTTOM_LEFT
                  text: "21.6 °C"
                  text_color: 0x38bdf8
                  text_font: montserrat_28
        - obj:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 0
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 10
            pad_all: 12
            widgets:
              - label:
                  text: "Energia PV"
                  text_color: 0x94a3b8
                  text_font: montserrat_12
              - label:
                  align: BOTTOM_LEFT
                  text: "4.2 kW"
                  text_color: 0x22c55e
                  text_font: montserrat_28
        - button:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 1
            bg_color: 0x2563eb
            radius: 10
            on_click:
              - lvgl.page.show: climate_page
            widgets:
              - label:
                  align: CENTER
                  text: "Przejdź: Klimat"
                  text_color: 0xffffff
        - button:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 1
            bg_color: 0x7c3aed
            radius: 10
            on_click:
              - lvgl.page.show: settings_page
            widgets:
              - label:
                  align: CENTER
                  text: "Przejdź: Ustawienia"
                  text_color: 0xffffff
    - id: climate_page
      bg_color: 0x0b1120
      pad_top: 46
      pad_bottom: 56
      pad_hor: 16
      widgets:
        - label:
            align: TOP_MID
            y: 6
            text: "Strona 2 — Klimat"
            text_color: 0x38bdf8
            text_font: montserrat_20
        - arc:
            align: CENTER
            y: 12
            width: 148
            height: 148
            min_value: 16
            max_value: 28
            value: 21
            arc_width: 14
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xf97316
              arc_width: 14
            widgets:
              - label:
                  align: CENTER
                  text: "21°C"
                  text_color: 0xf8fafc
                  text_font: montserrat_24
    - id: settings_page
      bg_color: 0x0b1120
      pad_top: 48
      pad_bottom: 56
      pad_hor: 20
      layout:
        type: FLEX
        flex_flow: COLUMN
        pad_row: 12
      widgets:
        - label:
            text: "Strona 3 — Ustawienia wyświetlacza"
            text_color: 0xc084fc
            text_font: montserrat_18
        - checkbox:
            text: "Wygaszacz ekranu po 60 s"
            checked: true
            text_color: 0xe2e8f0
        - checkbox:
            text: "Dźwięk kliknięcia (buzzer)"
            checked: false
            text_color: 0xe2e8f0
        - slider:
            width: 100%
            height: 14
            value: 80
            indicator:
              bg_color: 0xa855f7
`,
  },
  {
    id: 'cover_control',
    group: 'Cookbook ESPHome',
    label: 'Sterowanie roletą / bramą (bar + przyciski)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/cookbook/lvgl/',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: cover_page
      bg_color: 0x0f172a
      pad_all: 14
      layout:
        type: FLEX
        flex_flow: COLUMN
        flex_align_main: SPACE_BETWEEN
      widgets:
        - obj:
            width: 100%
            height: SIZE_CONTENT
            bg_opa: TRANSP
            border_width: 0
            pad_all: 0
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Roleta Taras"
                  text_color: 0xf8fafc
                  text_font: montserrat_20
              - label:
                  text: "65% otwarta"
                  text_color: 0x38bdf8
                  text_font: montserrat_14
        - bar:
            id: cover_pos_bar
            width: 100%
            height: 22
            min_value: 0
            max_value: 100
            value: 65
            radius: 8
            bg_color: 0x1e293b
            indicator:
              bg_color: 0x0ea5e9
              bg_grad_color: 0x38bdf8
              bg_grad_dir: HOR
        - obj:
            width: 100%
            height: 54
            bg_opa: TRANSP
            border_width: 0
            pad_all: 0
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              pad_column: 10
            widgets:
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0x16a34a
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "Otwórz"
                        text_color: 0xffffff
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0xd97706
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "STOP"
                        text_color: 0xffffff
              - button:
                  flex_grow: 1
                  height: 100%
                  bg_color: 0xdc2626
                  radius: 10
                  widgets:
                    - label:
                        align: CENTER
                        text: "Zamknij"
                        text_color: 0xffffff
        - obj:
            width: 100%
            height: 44
            bg_color: 0x1e293b
            border_width: 0
            radius: 10
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
              pad_column: 12
            widgets:
              - label:
                  text: "Kąt lameli"
                  text_color: 0x94a3b8
                  text_font: montserrat_14
              - slider:
                  flex_grow: 1
                  height: 12
                  value: 40
                  indicator:
                    bg_color: 0x38bdf8
`,
  },

  // =========================================================================
  // 2. UKŁADY / LAYOUTS (https://esphome.io/components/lvgl/layouts/)
  // =========================================================================
  {
    id: 'hello_world',
    group: 'Układy (Layouts)',
    label: 'Minimalny „Hello World!” (startowy przykład)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/',
    yaml: `lvgl:
  pages:
    - id: main_page
      widgets:
        - label:
            align: CENTER
            y: -26
            text: "Hello World!"
            text_font: montserrat_24
            text_color: 0x111827
        - button:
            id: hello_btn
            align: CENTER
            y: 28
            width: 140
            height: 44
            widgets:
              - label:
                  align: CENTER
                  text: "Click Me"
`,
  },
  {
    id: 'layout_flex',
    group: 'Układy (Layouts)',
    label: 'Układ FLEX (ROW, ROW_WRAP, flex_grow)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/layouts/',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: flex_page
      bg_color: 0x0f172a
      pad_all: 10
      layout:
        type: FLEX
        flex_flow: COLUMN
        pad_row: 10
      widgets:
        - obj:
            width: 100%
            height: 56
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 8
            pad_all: 8
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
              pad_column: 8
            widgets:
              - button:
                  flex_grow: 1
                  height: 36
                  bg_color: 0x2563eb
                  widgets:
                    - label:
                        align: CENTER
                        text: "grow: 1"
              - button:
                  flex_grow: 2
                  height: 36
                  bg_color: 0x16a34a
                  widgets:
                    - label:
                        align: CENTER
                        text: "grow: 2"
              - button:
                  width: 68
                  height: 36
                  bg_color: 0x7c3aed
                  widgets:
                    - label:
                        align: CENTER
                        text: "68px"
        - obj:
            width: 100%
            height: 152
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 8
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: ROW_WRAP
              flex_align_main: SPACE_EVENLY
              flex_align_cross: CENTER
              pad_row: 8
              pad_column: 8
            widgets:
              - button:
                  width: 82
                  height: 54
                  bg_color: 0x0ea5e9
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 1"
              - button:
                  width: 82
                  height: 54
                  bg_color: 0x14b8a6
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 2"
              - button:
                  width: 82
                  height: 54
                  bg_color: 0xf59e0b
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 3"
              - button:
                  width: 82
                  height: 54
                  bg_color: 0xef4444
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 4"
              - button:
                  width: 82
                  height: 54
                  bg_color: 0x8b5cf6
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 5"
              - button:
                  width: 82
                  height: 54
                  bg_color: 0xec4899
                  widgets:
                    - label:
                        align: CENTER
                        text: "Item 6"
`,
  },
  {
    id: 'grid_flex',
    group: 'Układy (Layouts)',
    label: 'Dashboard GRID [CONTENT, FR(1)] + FLEX WRAP',
    width: 480,
    height: 320,
    sourceUrl: 'https://esphome.io/components/lvgl/layouts/',
    yaml: `lvgl:
  bg_color: 0x0d1117
  pages:
    - id: dashboard_page
      bg_color: 0x0d1117
      pad_all: 10
      layout:
        type: GRID
        grid_columns: [FR(1), FR(1)]
        grid_rows: [CONTENT, FR(1), CONTENT]
        grid_cell_x_align: STRETCH
        grid_cell_y_align: STRETCH
        pad_row: 10
        pad_column: 10
      widgets:
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 0
            grid_cell_column_span: 2
            height: 40
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            border_side: BOTTOM
            radius: 8
            pad_left: 12
            pad_right: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Dom Inteligentny · Parter"
                  text_color: 0xf0f6fc
                  text_font: montserrat_16
              - label:
                  text: "14:32"
                  text_color: 0x58a6ff
                  text_font: montserrat_16
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 1
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            radius: 10
            pad_all: 12
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - label:
                  text: "Klimat"
                  text_color: 0x8b949e
                  text_font: montserrat_14
              - label:
                  text: "21.8°C"
                  text_color: 0x3fb950
                  text_font: montserrat_32
              - bar:
                  width: 100%
                  height: 12
                  value: 54
                  bg_color: 0x21262d
                  indicator:
                    bg_color: 0x3fb950
                    bg_grad_color: 0x58a6ff
                    bg_grad_dir: HOR
              - label:
                  text: "Wilgotność: 54%"
                  text_color: 0xc9d1d9
                  text_font: montserrat_14
        - obj:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 1
            bg_color: 0x161b22
            border_color: 0x30363d
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: ROW_WRAP
              flex_align_main: START
              flex_align_cross: START
              pad_row: 8
              pad_column: 8
            widgets:
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x238636
                  radius: 8
                  widgets:
                    - label:
                        align: CENTER
                        text: "Salon"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x1f6feb
                  radius: 8
                  widgets:
                    - label:
                        align: CENTER
                        text: "Kuchnia"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x30363d
                  radius: 8
                  widgets:
                    - label:
                        align: CENTER
                        text: "Brama"
              - button:
                  width: 96
                  height: 52
                  bg_color: 0x8957e5
                  radius: 8
                  widgets:
                    - label:
                        align: CENTER
                        text: "Scena Noc"
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 2
            grid_cell_column_span: 2
            height: 44
            bg_color: 0x161b22
            radius: 8
            pad_left: 14
            pad_right: 14
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Jasność ekranu"
                  text_color: 0xc9d1d9
                  text_font: montserrat_14
              - slider:
                  width: 220
                  height: 14
                  value: 75
                  indicator:
                    bg_color: 0x58a6ff
              - led:
                  color: 0x3fb950
                  width: 18
                  height: 18
`,
  },
  {
    id: 'layout_grid_shorthand',
    group: 'Układy (Layouts)',
    label: 'Układ GRID skrótowy (layout: 3x2)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/layouts/',
    yaml: `lvgl:
  bg_color: 0x111827
  pages:
    - id: grid_3x2_page
      bg_color: 0x111827
      pad_all: 10
      pad_row: 8
      pad_column: 8
      layout: 3x2
      widgets:
        - button:
            grid_cell_row_pos: 0
            grid_cell_column_pos: 0
            grid_cell_x_align: STRETCH
            grid_cell_y_align: STRETCH
            bg_color: 0x2563eb
            radius: 8
            widgets:
              - label:
                  align: CENTER
                  text: "R0, C0"
        - button:
            grid_cell_row_pos: 0
            grid_cell_column_pos: 1
            grid_cell_x_align: STRETCH
            grid_cell_y_align: STRETCH
            bg_color: 0x0891b2
            radius: 8
            widgets:
              - label:
                  align: CENTER
                  text: "R0, C1"
        - button:
            grid_cell_row_pos: 1
            grid_cell_column_pos: 0
            grid_cell_x_align: STRETCH
            grid_cell_y_align: STRETCH
            bg_color: 0x16a34a
            radius: 8
            widgets:
              - label:
                  align: CENTER
                  text: "R1, C0"
        - button:
            grid_cell_row_pos: 1
            grid_cell_column_pos: 1
            grid_cell_x_align: STRETCH
            grid_cell_y_align: STRETCH
            bg_color: 0xd97706
            radius: 8
            widgets:
              - label:
                  align: CENTER
                  text: "R1, C1"
        - button:
            grid_cell_row_pos: 2
            grid_cell_column_pos: 0
            grid_cell_column_span: 2
            grid_cell_x_align: STRETCH
            grid_cell_y_align: STRETCH
            bg_color: 0x7c3aed
            radius: 8
            widgets:
              - label:
                  align: CENTER
                  text: "R2, C0..C1 (column_span: 2)"
`,
  },

  // =========================================================================
  // 3. WIDGETY (https://esphome.io/components/lvgl/widgets/)
  // =========================================================================
  {
    id: 'widget_arc',
    group: 'Widgety (esphome.io)',
    label: 'arc — Łuki (NORMAL, REVERSE, SYMMETRICAL)',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#arc',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: arc_page
      bg_color: 0x0f172a
      pad_all: 10
      widgets:
        - label:
            align: TOP_MID
            text: "Tryby widgetu ARC (przeciągnij)"
            text_color: 0x94a3b8
            text_font: montserrat_14
        - arc:
            id: arc_normal
            x: 10
            y: 44
            width: 92
            height: 92
            min_value: 0
            max_value: 100
            value: 65
            mode: NORMAL
            arc_width: 10
            arc_color: 0x1e293b
            indicator:
              arc_color: 0x38bdf8
              arc_width: 10
            widgets:
              - label:
                  align: CENTER
                  text: "NORM"
                  text_color: 0xe2e8f0
                  text_font: montserrat_12
        - arc:
            id: arc_reverse
            align: TOP_MID
            y: 44
            width: 92
            height: 92
            min_value: 0
            max_value: 100
            value: 35
            mode: REVERSE
            arc_width: 10
            arc_color: 0x1e293b
            indicator:
              arc_color: 0x22c55e
              arc_width: 10
            widgets:
              - label:
                  align: CENTER
                  text: "REV"
                  text_color: 0xe2e8f0
                  text_font: montserrat_12
        - arc:
            id: arc_sym
            align: TOP_RIGHT
            x: -10
            y: 44
            width: 92
            height: 92
            min_value: -50
            max_value: 50
            value: 25
            mode: SYMMETRICAL
            arc_width: 10
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xf97316
              arc_width: 10
            widgets:
              - label:
                  align: CENTER
                  text: "SYM"
                  text_color: 0xe2e8f0
                  text_font: montserrat_12
        - arc:
            id: arc_semi
            align: BOTTOM_MID
            y: -6
            width: 170
            height: 88
            start_angle: 180
            end_angle: 360
            min_value: 0
            max_value: 100
            value: 72
            adjustable: false
            arc_width: 12
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xa855f7
              arc_width: 12
            widgets:
              - label:
                  align: BOTTOM_MID
                  y: -10
                  text: "72% (read-only)"
                  text_color: 0xf8fafc
                  text_font: montserrat_14
`,
  },
  {
    id: 'widget_bar_slider',
    group: 'Widgety (esphome.io)',
    label: 'bar + slider — Paski postępu i suwaki',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#bar',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: bar_slider_page
      bg_color: 0x0f172a
      pad_all: 14
      widgets:
        - label:
            x: 0
            y: 0
            text: "Bar (gradient) i Slider (interaktywny)"
            text_color: 0xe2e8f0
            text_font: montserrat_14
        - bar:
            id: cpu_bar
            x: 0
            y: 34
            width: 220
            height: 18
            value: 78
            radius: 9
            bg_color: 0x1e293b
            indicator:
              bg_color: 0x22c55e
              bg_grad_color: 0xef4444
              bg_grad_dir: HOR
        - bar:
            id: mem_bar
            x: 0
            y: 66
            width: 220
            height: 14
            value: 42
            bg_color: 0x1e293b
            indicator:
              bg_color: 0x38bdf8
        - slider:
            id: sld_main
            x: 0
            y: 110
            width: 220
            height: 16
            min_value: 0
            max_value: 100
            value: 60
            bg_color: 0x334155
            indicator:
              bg_color: 0xf59e0b
            knob:
              bg_color: 0xffffff
        - slider:
            id: sld_warmth
            x: 0
            y: 158
            width: 220
            height: 16
            min_value: 2000
            max_value: 6500
            value: 4000
            bg_color: 0x334155
            indicator:
              bg_color: 0xf97316
              bg_grad_color: 0x38bdf8
              bg_grad_dir: HOR
            knob:
              bg_color: 0xfef08a
        - slider:
            id: sld_vertical
            align: RIGHT_MID
            x: -14
            y: 10
            width: 18
            height: 170
            value: 70
            bg_color: 0x334155
            indicator:
              bg_color: 0xa855f7
            knob:
              bg_color: 0xf8fafc
`,
  },
  {
    id: 'widget_button_styles',
    group: 'Widgety (esphome.io)',
    label: 'button + style_definitions + theme',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#button',
    yaml: `lvgl:
  bg_color: 0x111827
  theme:
    button:
      bg_color: 0x2563eb
      bg_grad_color: 0x1d4ed8
      bg_grad_dir: VER
      radius: 10
      text_color: 0xffffff
      border_width: 0
      shadow_width: 10
      shadow_color: 0x000000
  style_definitions:
    - id: pill_btn
      radius: 24
      outline_width: 2
      outline_color: 0x38bdf8
      outline_pad: 3
    - id: danger_btn
      bg_color: 0xdc2626
      bg_grad_color: 0x991b1b
      bg_grad_dir: VER
  pages:
    - id: styles_page
      bg_color: 0x111827
      pad_all: 14
      layout:
        type: FLEX
        flex_flow: COLUMN
        flex_align_main: SPACE_EVENLY
        flex_align_cross: CENTER
      widgets:
        - button:
            width: 220
            height: 44
            widgets:
              - label:
                  align: CENTER
                  text: "Przycisk z globalnego theme"
        - button:
            styles: pill_btn
            width: 220
            height: 44
            checkable: true
            state:
              checked: true
            checked:
              bg_color: 0x16a34a
            widgets:
              - label:
                  align: CENTER
                  text: "Checkable + pill_btn (kliknij)"
        - button:
            styles: danger_btn
            width: 220
            height: 44
            widgets:
              - label:
                  align: CENTER
                  text: "Styl danger_btn (gradient)"
`,
  },
  {
    id: 'widget_buttonmatrix',
    group: 'Widgety (esphome.io)',
    label: 'buttonmatrix — Klawiatura + control + recolor',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#buttonmatrix',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: btnm_page
      bg_color: 0x0f172a
      pad_all: 10
      widgets:
        - buttonmatrix:
            id: keypad_matrix
            align: CENTER
            width: 100%
            height: 100%
            bg_opa: TRANSP
            border_width: 0
            pad_row: 6
            pad_column: 6
            one_checked: true
            items:
              bg_color: 0x1e293b
              text_color: 0xf8fafc
              border_color: 0x334155
              border_width: 1
              radius: 8
              checked:
                bg_color: 0x2563eb
                text_color: 0xffffff
            rows:
              - buttons:
                  - text: "1"
                  - text: "2"
                  - text: "3"
                  - text: "#22c55e ARM#"
                    control:
                      recolor: true
                      checkable: true
                      checked: true
              - buttons:
                  - text: "4"
                  - text: "5"
                  - text: "6"
                  - text: "#f59e0b HOME#"
                    control:
                      recolor: true
                      checkable: true
              - buttons:
                  - text: "7"
                  - text: "8"
                  - text: "9"
                  - text: "OFF"
                    control:
                      disabled: true
              - buttons:
                  - text: "CLR"
                  - text: "0"
                    width: 2
                  - text: "#ef4444 SOS#"
                    control:
                      recolor: true
`,
  },
  {
    id: 'widget_switch_checkbox',
    group: 'Widgety (esphome.io)',
    label: 'switch + checkbox — Przełączniki i pola wyboru',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#switch',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: toggles_page
      bg_color: 0x0f172a
      pad_all: 16
      layout:
        type: FLEX
        flex_flow: COLUMN
        flex_align_main: SPACE_EVENLY
      widgets:
        - obj:
            width: 100%
            height: 44
            bg_color: 0x1e293b
            border_width: 0
            radius: 10
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Oświetlenie korytarz"
                  text_color: 0xf8fafc
              - switch:
                  id: sw_hall
                  state:
                    checked: true
                  indicator:
                    checked:
                      bg_color: 0x22c55e
        - obj:
            width: 100%
            height: 44
            bg_color: 0x1e293b
            border_width: 0
            radius: 10
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Wentylacja (Boost)"
                  text_color: 0xf8fafc
              - switch:
                  id: sw_fan
                  checked: false
                  indicator:
                    checked:
                      bg_color: 0x38bdf8
        - checkbox:
            id: chk_auto
            text: "Tryb automatyczny wg czujnika ruchu"
            checked: true
            text_color: 0xe2e8f0
        - checkbox:
            id: chk_night
            text: "Przyciemnij nocą (22:00 – 06:00)"
            checked: false
            text_color: 0xe2e8f0
`,
  },
  {
    id: 'meter_round',
    group: 'Widgety (esphome.io)',
    label: 'meter — Prędkościomierz + gradient tick_style',
    width: 240,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#meter',
    yaml: `lvgl:
  bg_color: 0x0b1016
  pages:
    - id: gauge_page
      bg_color: 0x0b1016
      widgets:
        - meter:
            id: speed_meter
            align: CENTER
            width: 224
            height: 224
            bg_color: 0x131a24
            border_color: 0x2b3648
            border_width: 2
            text_color: 0xcbd5e1
            scales:
              - range_from: 0
                range_to: 100
                angle_range: 270
                rotation: 135
                ticks:
                  count: 41
                  width: 2
                  length: 8
                  color: 0x475569
                  major:
                    stride: 8
                    width: 3
                    length: 14
                    color: 0xf8fafc
                    label_gap: 12
                indicators:
                  - tick_style:
                      start_value: 0
                      end_value: 60
                      color_start: 0x22c55e
                      color_end: 0xeab308
                      width: 6
                  - tick_style:
                      start_value: 60
                      end_value: 100
                      color_start: 0xeab308
                      color_end: 0xef4444
                      width: 6
                  - line:
                      value: 68
                      width: 4
                      color: 0xf97316
                      r_mod: -14
                      rounded: true
        - label:
            text: "68%"
            align: BOTTOM_MID
            y: -30
            text_color: 0xf8fafc
            text_font: montserrat_22
        - label:
            text: "MOC"
            align: BOTTOM_MID
            y: -12
            text_color: 0x94a3b8
            text_font: montserrat_12
`,
  },
  {
    id: 'widget_inputs',
    group: 'Widgety (esphome.io)',
    label: 'dropdown + roller + spinbox + textarea',
    width: 480,
    height: 320,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#dropdown',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: inputs_page
      bg_color: 0x0f172a
      pad_all: 14
      layout:
        type: GRID
        grid_columns: [FR(1), FR(1)]
        grid_rows: [CONTENT, FR(1), FR(1)]
        grid_cell_x_align: STRETCH
        grid_cell_y_align: STRETCH
        pad_row: 12
        pad_column: 12
      widgets:
        - label:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 0
            grid_cell_column_span: 2
            text: "Pola wyboru i wprowadzania (ESPHome LVGL)"
            text_color: 0x94a3b8
            text_font: montserrat_16
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 1
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - label:
                  text: "Dropdown (Tryb pracy)"
                  text_color: 0x94a3b8
                  text_font: montserrat_12
              - dropdown:
                  id: mode_dropdown
                  width: 100%
                  selected: 1
                  bg_color: 0x0f172a
                  border_color: 0x475569
                  text_color: 0xf8fafc
                  options:
                    - "Wyłączony"
                    - "Automatyczny"
                    - "Komfort"
                    - "Oszczędny"
        - obj:
            grid_cell_column_pos: 1
            grid_cell_row_pos: 1
            grid_cell_row_span: 2
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - label:
                  text: "Roller (Strefa)"
                  text_color: 0x94a3b8
                  text_font: montserrat_12
              - roller:
                  id: zone_roller
                  width: 100%
                  height: 150
                  visible_row_count: 3
                  selected: 2
                  bg_color: 0x0f172a
                  border_color: 0x334155
                  text_color: 0xf8fafc
                  options:
                    - "Kuchnia"
                    - "Salon"
                    - "Sypialnia"
                    - "Biuro"
                    - "Garaż"
              - spinbox:
                  id: temp_spin
                  width: 150
                  height: 40
                  value: 215
                  digits: 3
                  decimal_places: 1
                  selected_digit: 1
                  bg_color: 0x0f172a
                  border_color: 0x38bdf8
                  text_color: 0x38bdf8
        - obj:
            grid_cell_column_pos: 0
            grid_cell_row_pos: 2
            bg_color: 0x1e293b
            border_color: 0x334155
            border_width: 1
            radius: 10
            pad_all: 10
            layout:
              type: FLEX
              flex_flow: COLUMN
              flex_align_main: SPACE_BETWEEN
            widgets:
              - label:
                  text: "Textarea (Notatka / PIN)"
                  text_color: 0x94a3b8
                  text_font: montserrat_12
              - textarea:
                  id: note_area
                  width: 100%
                  height: 76
                  text: "ESPHome LVGL v9"
                  placeholder: "Wpisz tekst..."
                  bg_color: 0x0f172a
                  border_color: 0x475569
                  text_color: 0xf8fafc
`,
  },
  {
    id: 'widget_indicators',
    group: 'Widgety (esphome.io)',
    label: 'spinner + qrcode + led + line',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#spinner',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: indicators_page
      bg_color: 0x0f172a
      pad_all: 12
      widgets:
        - spinner:
            id: boot_spinner
            x: 16
            y: 16
            width: 78
            height: 78
            spin_time: "2s"
            arc_length: 60deg
            arc_color: 0x1e293b
            indicator:
              arc_color: 0xff6347
        - label:
            x: 16
            y: 100
            text: "Spinner 2s"
            text_color: 0x94a3b8
            text_font: montserrat_12
        - qrcode:
            id: docs_qr
            align: TOP_RIGHT
            x: -14
            y: 12
            size: 112
            text: "https://esphome.io/components/lvgl/"
            dark_color: 0x0f172a
            light_color: 0xf8fafc
        - obj:
            x: 12
            y: 132
            width: 150
            height: 44
            bg_color: 0x1e293b
            border_width: 0
            radius: 10
            pad_hor: 12
            layout:
              type: FLEX
              flex_flow: ROW
              flex_align_main: SPACE_BETWEEN
              flex_align_cross: CENTER
            widgets:
              - led:
                  color: 0x22c55e
                  brightness: 100%
                  width: 20
                  height: 20
              - led:
                  color: 0xf59e0b
                  brightness: 85%
                  width: 20
                  height: 20
              - led:
                  color: 0xef4444
                  brightness: 100%
                  width: 20
                  height: 20
              - led:
                  color: 0x38bdf8
                  brightness: 55%
                  width: 20
                  height: 20
        - line:
            id: sparkline
            x: 12
            y: 186
            line_width: 3
            line_color: 0x38bdf8
            line_rounded: true
            points:
              - [0, 32]
              - [45, 22]
              - [95, 28]
              - [150, 8]
              - [210, 18]
              - [276, 4]
        - line:
            id: ref_line
            x: 12
            y: 186
            line_width: 1
            line_color: 0x64748b
            line_dash_width: 6
            line_dash_gap: 4
            points:
              - [0, 22]
              - [276, 22]
`,
  },
  {
    id: 'tabview_controls',
    group: 'Widgety (esphome.io)',
    label: 'tabview — Zakładki (Klawiatura + Status + QR)',
    width: 480,
    height: 320,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#tabview',
    yaml: `lvgl:
  bg_color: 0x111827
  pages:
    - id: tabs_page
      bg_color: 0x111827
      widgets:
        - tabview:
            id: main_tabs
            width: 100%
            height: 100%
            position: TOP
            size: 42
            bg_color: 0x111827
            text_color: 0xf1f5f9
            tabs:
              - id: tab_pad
                name: "Klawiatura"
                widgets:
                  - buttonmatrix:
                      align: CENTER
                      width: 92%
                      height: 86%
                      bg_opa: TRANSP
                      pad_row: 8
                      pad_column: 8
                      items:
                        bg_color: 0x1f2937
                        text_color: 0xf9fafb
                        border_color: 0x374151
                        radius: 8
                      rows:
                        - buttons:
                            - text: "1"
                            - text: "2"
                            - text: "3"
                        - buttons:
                            - text: "4"
                            - text: "5"
                            - text: "6"
                        - buttons:
                            - text: "7"
                            - text: "8"
                            - text: "9"
                        - buttons:
                            - text: "Anuluj"
                            - text: "0"
                            - text: "OK"
              - id: tab_status
                name: "Status"
                widgets:
                  - spinner:
                      align: LEFT_MID
                      x: 42
                      width: 64
                      height: 64
                      spin_time: "2s"
                      arc_length: 90
                      indicator:
                        arc_color: 0x38bdf8
                  - roller:
                      align: CENTER
                      width: 140
                      height: 130
                      visible_row_count: 3
                      selected: 1
                      bg_color: 0x1f2937
                      text_color: 0xf1f5f9
                      options:
                        - "Auto"
                        - "Komfort"
                        - "Eko"
                        - "Urlop"
                  - qrcode:
                      align: RIGHT_MID
                      x: -28
                      size: 116
                      text: "https://esphome.io/components/lvgl/"
                      dark_color: 0x0f172a
                      light_color: 0xf8fafc
`,
  },
  {
    id: 'widget_tileview_msgbox',
    group: 'Widgety (esphome.io)',
    label: 'tileview + msgbox — Kafelki i okno dialogowe',
    width: 320,
    height: 240,
    sourceUrl: 'https://esphome.io/components/lvgl/widgets/#tileview',
    yaml: `lvgl:
  bg_color: 0x0f172a
  pages:
    - id: tile_page
      bg_color: 0x0f172a
      widgets:
        - tileview:
            id: main_tileview
            width: 100%
            height: 100%
            bg_color: 0x0f172a
            tiles:
              - id: tile_0_0
                row: 0
                column: 0
                widgets:
                  - label:
                      align: TOP_MID
                      y: 12
                      text: "Kafelek 1 / 2 · Msgbox"
                      text_color: 0x94a3b8
                      text_font: montserrat_12
                  - msgbox:
                      id: alert_dialog
                      align: CENTER
                      y: 6
                      width: 264
                      height: 156
                      bg_color: 0x1e293b
                      border_color: 0x475569
                      border_width: 1
                      radius: 10
                      text_color: 0xf8fafc
                      title: "Aktualizacja ESPHome"
                      text: "Dostępna nowa wersja firmware 2026.x. Zainstalować teraz?"
                      close_button: true
                      buttons:
                        - "Później"
                        - "Instaluj"
              - id: tile_0_1
                row: 0
                column: 1
                widgets:
                  - label:
                      align: TOP_MID
                      y: 14
                      text: "Kafelek 2 / 2 · Diagnostyka"
                      text_color: 0x38bdf8
                      text_font: montserrat_16
                  - obj:
                      align: CENTER
                      y: 8
                      width: 260
                      height: 132
                      bg_color: 0x1e293b
                      border_color: 0x334155
                      border_width: 1
                      radius: 12
                      pad_all: 14
                      layout:
                        type: FLEX
                        flex_flow: COLUMN
                        flex_align_main: SPACE_BETWEEN
                      widgets:
                        - label:
                            text: "Wi-Fi RSSI: -58 dBm"
                            text_color: 0x22c55e
                            text_font: montserrat_14
                        - label:
                            text: "Wolna pamięć RAM: 148 KB"
                            text_color: 0xe2e8f0
                            text_font: montserrat_14
                        - bar:
                            width: 100%
                            height: 12
                            value: 74
                            bg_color: 0x0f172a
                            indicator:
                              bg_color: 0x38bdf8
`,
  },
];
