# Privacy

FoodRings is designed to let a person use the main diary on their phone without creating a FoodRings account.

## Local information

Meals, nutrition values, favourites, settings, recent-food templates and optional local AI chat are stored in app-private device storage. Android automatic app backup is disabled. FoodRings does not operate a cloud diary or an account server. The diary retains seven local calendar days including today; repeat suggestions retain up to ten days. Explicitly saved favourites, recipes and custom orders remain until removed. Local AI chat messages and network activity events expire after approximately 24 hours; Android may defer background cleanup until the app wakes.

Text pasted from other apps is read only after the user chooses a paste action. Screenshot OCR and on-device recognition process images locally. Clipboard data and OCR results are reviewed before a meal is saved.

## Optional network operations

| User action | Destination and data |
| --- | --- |
| Approve online photo recognition | FreeAPI Vision, optional Food-101 fallback: re-encoded reviewed image and optional food hint. Metadata removal and face masking help, but may not detect every identifying detail. |
| Look up barcode or food name | Open Food Facts: product code or food-name query. Automatic unmatched-name lookup starts disabled. |
| Look up a restaurant location | Photon: typed restaurant name and optional city. |
| Open web search or external AI | Chosen external browser/provider; the prompt is copied to the clipboard and submitted by the user. FoodRings does not receive the browser login token or password. |
| Download optional Qwen model | Hugging Face and its file-delivery hosts: model request. Inference runs on the device after successful setup. |

Network services may receive IP addresses and request metadata and may retain submitted data under their own policies. FoodRings cannot verify or erase records in external providers.

The **Offline only** setting blocks new FoodRings network calls and browser handoffs and disables enabled photo/name automation. Other applications, existing browser sessions, Android services and data that has already been sent are outside its control.

Local activity history records attempted destinations, times and limited request details. It is visible from the privacy screen. Emergency delete clears the app's local diary, pending scans, chat and activity records after confirmation. Exported backups, original gallery images, Android clipboard, model files and browser accounts are handled separately.

## Backup and sharing

A user-created JSON diary backup is unencrypted and can contain food photos and personal information. Store it privately. Never commit it to Git or share it as a test fixture. A public repository contains source code and synthetic test data only.

## Limits

Nutrition values are estimates until checked against the actual serving. No scanner identifies every ingredient or allergen. The source is not a guarantee of the security of Android, an installed APK or external services.
