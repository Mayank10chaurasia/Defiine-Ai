# V3.1 editorial illustrations
Original V3 assets remain available in the preserved V3 site. The nine local WebP replacements were created with image generation using the approved V22 ink artwork as a style reference, then resized and encoded for web delivery.

Shared art direction: hand-printed dry charcoal-plum ink (#1b141c), pale blush paper (#f7f3f7), crimson (#c81e1e), coral (#eb7b5c), muted orchid (#bb8dc1), natural adult faces and gestures, restrained fine paper grain, no gold, 3D, text, logos, or decorative blobs.

Scenes:
- hero-interview-stage: interviewer and candidate talking at a desk, coral sweater.
- resume-intelligence: recruiter reading resumes, crimson blouse and dark blazer.
- ai-interviewer-orb: centered voice-assistant portrait with subtle headset microphone.
- hiring-workspace-network: two colleagues arranging paper job applications.
- company-hr-banner: two hiring colleagues reviewing a candidate sheet, orchid scarf.
- candidate-voice-studio: confident candidate preparing for an interview at a laptop.
- recruiter-insights-visual: colleagues reviewing a paper candidate report.
- application-review-editorial: overhead application review scene with red pencil.
- structured-conversation-editorial: interviewer speaking into a microphone, orchid clothing.

The image references and layout are centralized in the existing BrandPrimitives and marketing components. No original backend or auth API was changed by the visual refinement.

## Expanded artwork and fit correction
Nineteen newly generated scenes replace the repeated image placements on About, How it works, Contact, sign-in, sign-up, not-found and the interview/recruiter workspace. Each actual picture placement has its own asset (including the two related voice-assistant portraits). The original nine home-page scenes are preserved. Generation used the existing V3.1 sheet as a style reference with the same palette and a new instruction for generous paper margins and fully visible heads and hair. New source mappings live in `src/assets/editorialAssets.ts`.

Artwork frames use `object-fit: contain`, not cover. Feature cards have a consistent 3:2 image region, and hover no longer zooms the illustration out of its frame. Role cards, login/signup panels, contact artwork and interview thumbnails also use contained artwork.

## V3.1 presentation polish
The About hero has a unique new landscape illustration of three colleagues talking at a table. The voice assistant artwork was reformatted into one seamless landscape illustration for alignment with its neighboring feature cards. Public artwork uses natural dimensions and transparent layout wrappers, and auth illustrations use a larger viewport-aware maximum height. No extra coloured matte or backdrop is applied.

## FAQ illustration
Original generated 4:3 scratchy charcoal/brick-red editorial scene of two adults looking at an open reference book with a question mark. The full illustration is used only in the FAQ with no extra colored matte. Optimized to 1200 × 900 WebP without changing the composition.

- `how-it-works-hero.webp` — original generated editorial illustration of a recruiter and candidate reviewing the hiring journey; optimized WebP, unique to the How it works hero.
