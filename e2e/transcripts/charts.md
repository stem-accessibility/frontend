# What a screen reader would say: /charts with the line example

- Page: `/charts`
- Made from Chrome/158.0.8127.88's accessibility tree by `e2e/heard/run.mjs`. The wording is the tool's, not a real screen reader's.

## Reading order (browse mode, from the top)

1. link, "Skip to main content"
2. banner landmark
3. link, "STEM-Accessibility home"
4. navigation landmark "Primary navigation"
5. link, "About"
6. link, "Browse"
7. navigation landmark "Authentication"
8. link, "Try it"
9. link, "Log in"
10. main landmark
11. heading level 1, "Audio Charts with Erie"
12. Upload a CSV or a picture of a chart, map your columns, and generate an Erie-based sonification with a shareable permalink.
13. heading level 2, "Chart type & preset"
14. Choose a chart preset to see a built-in example. You can still upload your own CSV at any time.
15. button, "Line (time series)", pressed
16. button, "Bar (categories)"
17. button, "Histogram"
18. button, "Scatter (spatial)"
19. button, "Scatter (temporal)"
20. button, "Boxplot (summary)"
21. button, "Pie (proportions)"
22. button, "Use example data for Line (time series)"
23. region "Read a chart image"
24. heading level 2, "Read a chart image"
25. Reading chart images needs the built-in reader, which is not available right now. Upload a CSV instead.
26. heading level 2, "Upload CSV"
27. Choose a CSV file
28. button, "Choose a CSV file", value "No file chosen"
29. Expects column names in the first row. Up to 2,000 rows are used.
30. region "Chart specification (optional)"
31. heading level 2, "Chart specification (optional)"
32. Choose a Vega-Lite JSON file
33. button, "Choose a Vega-Lite JSON file", value "No file chosen"
34. Describes the chart from a Vega-Lite specification instead of the column mapping. If the specification does not contain its data, upload the CSV first and it is applied to that. Data is never fetched from web addresses in the file.
35. heading level 2, "Column Mapping"
36. Based on the selected preset, only relevant columns are shown.
37. Value column [combo box "Value column"]
38. Time column [combo box "Time column"]
39. region "Chart options"
40. heading level 2, "Chart options"
41. Optional. These words are used in the chart, the data table and the navigable chart.
42. Chart title
43. text field, "Chart title", description "Optional. These words are used in the chart, the data table and the navigable chart."
44. Horizontal axis label
45. text field, "Horizontal axis label"
46. Vertical axis label
47. text field, "Vertical axis label"
48. heading level 2, "Sonification"
49. button, "Play sonification"
50. Audio is generated client-side using Erie.
51. heading level 2, "Visual chart"
52. graphic, "Chart: value by time. The data table and navigable chart below give the same information as text."
53. region "Data table"
54. heading level 2, "Data table"
55. region "Data from line-example.csv"
56. table "Data from line-example.csv (8 rows)", 9 rows
57. Data from line-example.csv (8 rows)
58. row: time | value
59. row: 0 | 10
60. row: 1 | 20
61. row: 2 | 15
62. row: 3 | 30
63. row: 4 | 25
64. row: 5 | 40
65. row: 6 | 35
66. row: 7 | 50
67. region "Navigable chart"
68. heading level 2, "Navigable chart"
69. Explore the chart as a structured outline. Use the arrow keys to move: Up and Down change level, Left and Right move between items. Press ? for all keys and t to open the data as a table.
70. region "Navigable chart"
71. tree "Navigable chart"
72. tree item, "Value by time, a line chart, with axes time and value. Press ? for help.", collapsed, selected
73. region "Permalink"
74. heading level 2, "Permalink"
75. Saves this data, its settings and any specification to your account and gives you a link anyone can open. Changing the chart afterwards does not change a link you already made.
76. Sign in to save a link. [link "Sign in (opens in a new tab)"], then come back here and create the link.
77. button, "Create permalink", unavailable
78. content information landmark "Footer"
79. Questions?
80. link, "stem-accessibility@uw.edu"
81. link, "Source code on GitHub (opens in a new tab)"
82. link, "Submit an issue (opens in a new tab)"
83. Tree, list, and array STEM images use code and designs from [link "Arboretum (opens in a new tab)"] by Kanchi, Frierson, Potluri, Metoyer, Mankoff, Natsuhara, and Wang ([link "paper (opens in a new tab)"]), used under the MIT license.
84. Navigable charts use [link "Olli (opens in a new tab)"] from the MIT Visualization Group, used under the BSD 3-Clause license.
85. ©
86. 2026
87. STEM-Accessibility

## Tab order (what each Tab stop announces)

1. link, "Skip to main content"
2. link, "STEM-Accessibility home"
3. link, "About"
4. link, "Browse"
5. link, "Try it"
6. link, "Log in"
7. link, "Erie"
8. button, "Line (time series)", pressed
9. button, "Bar (categories)"
10. button, "Histogram"
11. button, "Scatter (spatial)"
12. button, "Scatter (temporal)"
13. button, "Boxplot (summary)"
14. button, "Pie (proportions)"
15. button, "Use example data for Line (time series)"
16. button, "Choose a CSV file", value "No file chosen"
17. button, "Choose a Vega-Lite JSON file", value "No file chosen"
18. combo box, "Value column", collapsed, value "value"
19. combo box, "Time column", collapsed, value "time"
20. text field, "Chart title", description "Optional. These words are used in the chart, the data table and the navigable chart."
21. text field, "Horizontal axis label"
22. text field, "Vertical axis label"
23. button, "Play sonification"
24. application, (no name)
25. group, (no name)
26. group, (no name)
27. group, (no name)
28. group, (no name)
29. group, (no name)
30. group, (no name)
31. group, "0 1 2 3 4 5 6 7 0 15 30 45 60"
32. region, "Data from line-example.csv"
33. tree item, "Value by time, a line chart, with axes time and value. Press ? for help.", collapsed, selected
34. link, "Sign in (opens in a new tab)"
35. link, "stem-accessibility@uw.edu"
36. link, "Source code on GitHub (opens in a new tab)"
37. link, "Submit an issue (opens in a new tab)"
38. link, "Arboretum (opens in a new tab)"
39. link, "paper (opens in a new tab)"
40. link, "Olli (opens in a new tab)"

## Heard during: Play sonification, to the end

Live-region announcements (the screen reader says these) and the page's own speech (Web Speech, spoken by the browser, over the screen reader).

- 0.0 s, speech: To stop playing the sonification, press the X key.
- 0.0 s, speech: line-example.csv.
- 0.1 s, speech: Column "value" is mapped to pitch. Column "time" is mapped to time.
- 0.1 s, speech: This stream has the following sound mappings.
- 0.1 s, speech: The time is mapped to time. The duration of the stream is 5 seconds
- 0.1 s, speech: The value is mapped to pitch. The minimum value 8 is mapped to
- 0.4 s, speech: , and the maximum value 52 is mapped to
- 0.7 s, speech: Start playing.
- 6.3 s, speech: Finished.

## Findings by rule

Candidates found by simple rules (e2e/heard/heard.mjs). Some are usual screen reader behaviour; a review decides which are worth changing.

### same-name-nearby (6)

- reading 23, 24: "Read a chart image" is heard 2 times in 2 lines (region, heading).
- reading 30, 31: "Chart specification (optional)" is heard 2 times in 2 lines (region, heading).
- reading 39, 40: "Chart options" is heard 2 times in 2 lines (region, heading).
- reading 53, 54: "Data table" is heard 2 times in 2 lines (region, heading).
- reading 55, 56, 57: "Data from line-example.csv" is heard 3 times in 3 lines (region, table, caption).
- reading 67, 68, 70, 71: "Navigable chart" is heard 4 times in 5 lines (region, heading, region, tree).

### label-then-control (5)

- reading 27-28: "Choose a CSV file" is read as text, then again as the button's name (usual in browse mode; only worth changing if it adds up).
- reading 32-33: "Choose a Vega-Lite JSON file" is read as text, then again as the button's name (usual in browse mode; only worth changing if it adds up).
- reading 42-43: "Chart title" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).
- reading 44-45: "Horizontal axis label" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).
- reading 46-47: "Vertical axis label" is read as text, then again as the textbox's name (usual in browse mode; only worth changing if it adds up).

### description-also-text (1)

- "Chart title": The description of "Chart title" is also on the page as text, so a reader going down the page hears it twice.

### unnamed-focus-stop (7)

- tab 24: Tab stop 24 (application) has no name.
- tab 25: Tab stop 25 (group) has no name.
- tab 26: Tab stop 26 (group) has no name.
- tab 27: Tab stop 27 (group) has no name.
- tab 28: Tab stop 28 (group) has no name.
- tab 29: Tab stop 29 (group) has no name.
- tab 30: Tab stop 30 (group) has no name.

### heard-twice (2)

- Play sonification, to the end: "value is mapped to pitch" is heard 2 times (speech, speech).
- Play sonification, to the end: "time is mapped to time" is heard 2 times (speech, speech).

### long-line (1)

- reading 34: Line 34 is 41 words long.
