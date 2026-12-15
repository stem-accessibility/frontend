# What a screen reader would say: /charts with the line example

- Page: `/charts`
- Made from Chrome/158.0.8127.88's accessibility tree by `e2e/heard/run.mjs`. The wording is the tool's, not a real screen reader's.

## Reading order (browse mode, from the top)

1. link, "Skip to main content"
2. banner landmark
3. link, "STEM-Accessibility, go to your dashboard"
4. navigation landmark "Primary navigation"
5. link, "About"
6. link, "Browse"
7. navigation landmark "Application navigation"
8. link, "Dashboard"
9. link, "Create"
10. dev@localhost
11. button, "Log out"
12. main landmark
13. heading level 1, "Audio Charts with Erie"
14. Upload a CSV or a picture of a chart, map your columns, and generate an Erie-based sonification with a shareable permalink.
15. heading level 2, "Chart type & preset"
16. Choose a chart preset to see a built-in example. You can still upload your own CSV at any time.
17. button, "Line (time series)", pressed
18. button, "Bar (categories)"
19. button, "Histogram"
20. button, "Scatter (spatial)"
21. button, "Scatter (temporal)"
22. button, "Boxplot (summary)"
23. button, "Pie (proportions)"
24. button, "Use example data for Line (time series)"
25. region "Read a chart image"
26. heading level 2, "Read a chart image"
27. Reading chart images is not available right now. Upload a CSV instead.
28. heading level 2, "Upload CSV"
29. Choose a CSV file
30. button, "Choose a CSV file", value "No file chosen"
31. Expects column names in the first row. Up to 2,000 rows are used.
32. region "Chart specification (optional)"
33. heading level 2, "Chart specification (optional)"
34. Choose a Vega-Lite JSON file
35. button, "Choose a Vega-Lite JSON file", value "No file chosen"
36. Describes the chart from a Vega-Lite specification instead of the column mapping. If the specification does not contain its data, upload the CSV first and it is applied to that. Data is never fetched from web addresses in the file.
37. heading level 2, "Column Mapping"
38. Based on the selected preset, only relevant columns are shown.
39. Value column [combo box "Value column"]
40. Time column [combo box "Time column"]
41. region "Chart options"
42. heading level 2, "Chart options"
43. Optional. These words are used in the chart, the data table and the navigable chart.
44. Chart title
45. text field, "Chart title", description "Optional. These words are used in the chart, the data table and the navigable chart."
46. Horizontal axis label
47. text field, "Horizontal axis label"
48. Vertical axis label
49. text field, "Vertical axis label"
50. region "Sonification"
51. heading level 2, "Sonification"
52. heading level 3, "What you will hear"
53. A voice first reads the title and explains how the sound works. Then you will hear 8 short notes over about 5 seconds, one for each row, in order of time. Higher notes mean a higher value. The highest note is 50 (time 7) and the lowest is 10 (time 0). It starts at 10 (time 0) and ends at 50 (time 7). Overall the notes rise.
54. button, "Play sonification", description "Audio is generated in your browser using Erie. To stop it, use the Stop button, press Escape, or move to another control."
55. button, "Stop sonification", unavailable
56. Audio is generated in your browser using Erie. To stop it, use the Stop button, press Escape, or move to another control.
57. heading level 2, "Visual chart"
58. graphic, "Chart: value by time. The data table and navigable chart below give the same information as text."
59. region "Data table"
60. heading level 2, "Data table"
61. region "Data from line-example.csv"
62. table "Data from line-example.csv (8 rows)", 9 rows
63. Data from line-example.csv (8 rows)
64. row: time | value
65. row: 0 | 10
66. row: 1 | 20
67. row: 2 | 15
68. row: 3 | 30
69. row: 4 | 25
70. row: 5 | 40
71. row: 6 | 35
72. row: 7 | 50
73. region "Navigable chart"
74. heading level 2, "Navigable chart"
75. Explore the chart as a structured outline. Use the arrow keys to move: Up and Down change level, Left and Right move between items. Press ? for all keys and t to open the data as a table.
76. region "Navigable chart"
77. tree "Navigable chart"
78. tree item, "Value by time, a line chart, with axes time and value. Press ? for help.", collapsed, selected
79. region "Permalink"
80. heading level 2, "Permalink"
81. Saves this data, its settings and any specification to your account and gives you a link anyone can open. Changing the chart afterwards does not change a link you already made.
82. button, "Create permalink"
83. content information landmark "Footer"
84. Questions?
85. link, "Resources"
86. link, "stem-accessibility@uw.edu"
87. link, "Source code on GitHub (opens in a new tab)"
88. link, "Submit an issue (opens in a new tab)"
89. Tree, list, and array STEM images use code and designs from [link "Arboretum (opens in a new tab)"] by Kanchi, Frierson, Potluri, Metoyer, Mankoff, Natsuhara, and Wang ([link "paper (opens in a new tab)"]), used under the MIT license.
90. Navigable charts use [link "Olli (opens in a new tab)"] from the MIT Visualization Group, used under the BSD 3-Clause license.
91. Math uses [link "MathJax (opens in a new tab)"] and the [link "Speech Rule Engine (opens in a new tab)"], used under the Apache 2.0 license.
92. ©
93. 2026
94. STEM-Accessibility

## Tab order (what each Tab stop announces)

1. link, "Skip to main content"
2. link, "STEM-Accessibility, go to your dashboard"
3. link, "About"
4. link, "Browse"
5. link, "Dashboard"
6. link, "Create"
7. button, "Log out"
8. link, "Erie"
9. button, "Line (time series)", pressed
10. button, "Bar (categories)"
11. button, "Histogram"
12. button, "Scatter (spatial)"
13. button, "Scatter (temporal)"
14. button, "Boxplot (summary)"
15. button, "Pie (proportions)"
16. button, "Use example data for Line (time series)"
17. button, "Choose a CSV file", value "No file chosen"
18. button, "Choose a Vega-Lite JSON file", value "No file chosen"
19. combo box, "Value column", collapsed, value "value"
20. combo box, "Time column", collapsed, value "time"
21. text field, "Chart title", description "Optional. These words are used in the chart, the data table and the navigable chart."
22. text field, "Horizontal axis label"
23. text field, "Vertical axis label"
24. button, "Play sonification", description "Audio is generated in your browser using Erie. To stop it, use the Stop button, press Escape, or move to another control."
25. button, "Stop sonification", unavailable
26. application, (no name)
27. group, (no name)
28. group, (no name)
29. group, (no name)
30. group, (no name)
31. group, (no name)
32. group, (no name)
33. group, "0 1 2 3 4 5 6 7 0 15 30 45 60"
34. region, "Data from line-example.csv"
35. tree item, "Value by time, a line chart, with axes time and value. Press ? for help.", collapsed, selected
36. button, "Create permalink"
37. link, "Resources"
38. link, "stem-accessibility@uw.edu"
39. link, "Source code on GitHub (opens in a new tab)"
40. link, "Submit an issue (opens in a new tab)"
41. link, "Arboretum (opens in a new tab)"
42. link, "paper (opens in a new tab)"
43. link, "Olli (opens in a new tab)"
44. link, "MathJax (opens in a new tab)"
45. link, "Speech Rule Engine (opens in a new tab)"

## Heard during: Play sonification, to the end

Live-region announcements (the screen reader says these) and the page's own speech (Web Speech, spoken by the browser, over the screen reader).

- 0.0 s, live (status): Playing…
- 0.0 s, speech: line-example.csv.
- 0.0 s, speech: This stream has the following sound mappings.
- 0.1 s, speech: The time is mapped to time. The duration of the stream is 5 seconds
- 0.1 s, speech: The value is mapped to pitch. The minimum value 10 is mapped to
- 0.4 s, speech: , and the maximum value 50 is mapped to
- 0.7 s, speech: Start playing.
- 6.3 s, speech: Finished.
- 6.3 s, live (status): (cleared)

## Findings by rule

Candidates found by simple rules (e2e/heard/heard.mjs). Some are usual screen reader behaviour; a review decides which are worth changing.

### same-name-nearby (6)

- reading 25, 26: "Read a chart image" is heard 2 times in 2 lines (region, heading).
- reading 32, 33: "Chart specification (optional)" is heard 2 times in 2 lines (region, heading).
- reading 41, 42: "Chart options" is heard 2 times in 2 lines (region, heading).
- reading 59, 60: "Data table" is heard 2 times in 2 lines (region, heading).
- reading 61, 62, 63: "Data from line-example.csv" is heard 3 times in 3 lines (region, table, caption).
- reading 73, 74, 76, 77: "Navigable chart" is heard 4 times in 5 lines (region, heading, region, tree).

### label-then-control (5)

- reading 29-30: "Choose a CSV file" is read as text, then again as the button's name (usual in browse mode; only worth changing if it adds up).
- reading 34-35: "Choose a Vega-Lite JSON file" is read as text, then again as the button's name (usual in browse mode; only worth changing if it adds up).
- reading 44-45: "Chart title" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).
- reading 46-47: "Horizontal axis label" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).
- reading 48-49: "Vertical axis label" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).

### description-also-text (2)

- "Chart title": The description of "Chart title" is also on the page as text, so a reader going down the page hears it twice.
- "Play sonification": The description of "Play sonification" is also on the page as text, so a reader going down the page hears it twice.

### unnamed-focus-stop (7)

- tab 26: Tab stop 26 (application) has no name.
- tab 27: Tab stop 27 (group) has no name.
- tab 28: Tab stop 28 (group) has no name.
- tab 29: Tab stop 29 (group) has no name.
- tab 30: Tab stop 30 (group) has no name.
- tab 31: Tab stop 31 (group) has no name.
- tab 32: Tab stop 32 (group) has no name.

### long-line (2)

- reading 53: Line 53 is 67 words long.
- reading 36: Line 36 is 41 words long.
