---
'@adminium/server': patch
'@adminium/legal-kit': patch
'@adminium/docs': patch
---

**A shop outside the EU is no longer told it lacks EU-only legal texts.** The legal kit's EU switch (`eu_on`) is 1 while the EU parts show and empty while they do not, and Adminium read that empty value as "not said", so it counted the terms and withdrawal information as needed for a business with a country outside the EU. An empty value of a column Adminium works out itself (a formula, like `eu_on`) now reads as "off"; an empty yes/no the owner fills in still reads as "not said". No country set still shows the EU parts. The legal kit adds `euLegalSwitch()` for the manifest's `legal.eu` and `EU_SWITCH_FLOOR` (0.3.87).
