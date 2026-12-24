# Changelog

## 0.1.0 (2026-12-24)


### Features

* add the German locale, font and glyph tests and reference example 1 ([#31](https://github.com/knotum/sheetsmith/issues/31)) ([ef57a5d](https://github.com/knotum/sheetsmith/commit/ef57a5d92e9f39ec2fc41abd1c36487c0fad4b57))
* build the four variants with the page frame and the default theme ([#23](https://github.com/knotum/sheetsmith/issues/23)) ([ccd5ab0](https://github.com/knotum/sheetsmith/commit/ccd5ab0d1b47ff28ce652ca6f20cae90943c61e5))
* compose every printed form once in the IR ([#38](https://github.com/knotum/sheetsmith/issues/38)) ([30d373d](https://github.com/knotum/sheetsmith/commit/30d373d06013441d520ff522b7b681e11d73a69d))
* draw tables and notes with repeated heads, decimal columns and gap cells ([#29](https://github.com/knotum/sheetsmith/issues/29)) ([bc825b2](https://github.com/knotum/sheetsmith/commit/bc825b28c65b56a7b12036ef38f8a4d4fe36883a))
* draw text and math gaps and list their answers in the key ([#27](https://github.com/knotum/sheetsmith/issues/27)) ([218ee49](https://github.com/knotum/sheetsmith/commit/218ee49504464e58f02c5b3687ee2c56c942363e))
* draw work fields and solutions per variant and fail on oversize parts ([#24](https://github.com/knotum/sheetsmith/issues/24)) ([2b841b1](https://github.com/knotum/sheetsmith/commit/2b841b13d267f5ebcf7f84ecc824dd8ed638a326))
* hold every PDF to PDF/UA-1 unless told otherwise ([#54](https://github.com/knotum/sheetsmith/issues/54)) ([4633798](https://github.com/knotum/sheetsmith/commit/46337986046cf1230f59683f285b15a48601887d))
* lint formulas with KaTeX strict and render them with mitex ([#25](https://github.com/knotum/sheetsmith/issues/25)) ([dc4c944](https://github.com/knotum/sheetsmith/commit/dc4c94455bbea0c31713dc8e119de4ea9ee234d1))
* load config and YAML with positions and report author errors through sheetsmith check ([#20](https://github.com/knotum/sheetsmith/issues/20)) ([0e5d686](https://github.com/knotum/sheetsmith/commit/0e5d686bb5ad249b076bcadb34c24b591cce770e))
* parse document text with the closed grammar and build the IR ([#22](https://github.com/knotum/sheetsmith/issues/22)) ([b49f7c2](https://github.com/knotum/sheetsmith/commit/b49f7c26f0e828fabe506184c565fdb64a37bc0b))
* refuse a gap in a side block's caption and give grouped figures their whole column ([#42](https://github.com/knotum/sheetsmith/issues/42)) ([a2335b0](https://github.com/knotum/sheetsmith/commit/a2335b0e894b538fa7c64b5d2a542957babd5043))
* report missing fonts in check and keep a result with the end of its solution ([#43](https://github.com/knotum/sheetsmith/issues/43)) ([9025566](https://github.com/knotum/sheetsmith/commit/90255665a14e836184a0954b7a9f49f61197c3c0))
* resolve references and number problems, parts and figures once ([#28](https://github.com/knotum/sheetsmith/issues/28)) ([733df3d](https://github.com/knotum/sheetsmith/commit/733df3d478eae8388671066c0289024a3759c7e3))
* run only the pinned, hash-verified Typst through sheetsmith setup ([#19](https://github.com/knotum/sheetsmith/issues/19)) ([0b1a0cc](https://github.com/knotum/sheetsmith/commit/0b1a0cc31cd934185d22ba10e2bb4494409dd770))
* stage themed figures and draw figure rows and side blocks ([#30](https://github.com/knotum/sheetsmith/issues/30)) ([563e93d](https://github.com/knotum/sheetsmith/commit/563e93dc41e07ca674ba5daf3a450552be83164e))
* validate documents against schema v1 for phase A ([#21](https://github.com/knotum/sheetsmith/issues/21)) ([1b42df7](https://github.com/knotum/sheetsmith/commit/1b42df790428003d4cb5c9127e369c4944c412bf))


### Bug Fixes

* measure cells of right, centred and decimal columns from their own edge ([#39](https://github.com/knotum/sheetsmith/issues/39)) ([334ede9](https://github.com/knotum/sheetsmith/commit/334ede9f725095deeccec9679db1e3834ab191e4))
