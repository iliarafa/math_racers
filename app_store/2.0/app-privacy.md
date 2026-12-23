# Math Racer 2.0.0 · iOS build 14

## App Privacy in App Store Connect

Open **Apps → Math Racer 2026 → App Privacy → Data Types → Edit**. Choose **Yes, we collect data from this app**. Add the types below and complete each setup. Review the product page preview before publishing. [Apple’s instructions for editing privacy responses](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) explain when the updated label becomes public.

These are recommended answers for the iPhone and iPad build, based on the native release bundle, the leaderboard submission code, the multiplayer service and the request fields retained by Supabase. The developer is responsible for confirming all uses, including any reporting or exports outside this project.

| Category | Select | Purpose | Linked to identity | Tracking |
| --- | --- | --- | --- | --- |
| Identifiers | User ID | App Functionality | Yes | No |
| User Content | Gameplay Content | App Functionality and Product Personalization | Yes | No |
| Contact Info | Name | App Functionality | Yes | No |
| Location | Coarse Location | App Functionality | Yes | No |
| Diagnostics | Performance Data | App Functionality | Yes | No |
| Diagnostics | Other Diagnostic Data | App Functionality | Yes | No |

## Why these answers

- **User ID and Gameplay Content.** Public leaderboard entries include a persistent profile ID, driver name, scores, times, mistakes, accuracy and race settings. The player can skip the first submission. After a name is saved, later eligible results post automatically. A random ID still connects this data to the same driver. Find a Rival also uses a skill band to choose an opponent and race difficulty, which is why I recommend Product Personalization for gameplay. Detailed mastery data and the full rating stay on the device.
- **Name.** This is a conservative choice for the current free-text prompt, which says “Your name” and publishes what the player enters. A nickname alone falls under User ID. Revisit Name if the app restricts the field to generated aliases and no longer solicits real names.
- **Coarse Location and Diagnostics.** Supabase retains leaderboard request records with IP-derived city and country, server response times, request paths and technical headers. Some request URLs include the driver ID when looking up an existing score. Treat these fields as linked. They support troubleshooting and security. There is no GPS request or precise-location feature.
- **Tracking.** No cross-company advertising, ad measurement or data broker use was found. Linking a best score to a profile does not amount to advertising tracking.

[Apple’s data definitions](https://developer.apple.com/app-store/app-privacy-details/) cover screen names, optional features, matchmaking and IP addresses. [Supabase’s logs documentation](https://supabase.com/docs/guides/observability/logs) explains retention by plan.

## Before publishing

- Enter the [Privacy Policy URL](https://iliarafa.github.io/math_racers/privacy/). The optional [Privacy Choices URL](https://iliarafa.github.io/math_racers/privacy/#contact) points to the instructions for requesting removal. The [Support URL](https://iliarafa.github.io/math_racers/) goes in the version’s support field.
- Leave Purchases, advertising and marketing unchecked for this build. It excludes the native purchase SDK. Vercel Web Analytics runs only in the browser game. Support email is handled outside the native app.
- This assumes the technical logs are used for operations and security. If you use them to measure player behavior or audiences, add Analytics to the affected types. If a provider uses an identifier to recognize a device across sessions, review Device ID as well. No such use was found in the app code.
- For App Review, the policy is available under **Paddock → Garage → Privacy Policy**. It can be read offline. Removing local progress does not erase published leaderboard scores.
