# Manual expense receipt checkpoint

D37/M37: the Add/Edit Expense form has a working optional image picker. Receipt and expense are saved together in the existing revision-checked PostgreSQL transaction. Editing without selecting an image retains the existing receipt. A replacement removes the prior image identifier, and deleting the expense automatically removes its receipt. Private attachment URLs still use the original trip access rules and are not public image links.

- PNG and JPEG are validated with the existing byte and pixel limits. GIF and WebP are normalized to a bounded still PNG, so they are usable as receipt images without adding new stored MIME types. Expense validation errors do not echo the uploaded bytes.
- The new backend tests passed: format normalization, atomic rejection, existing-image preservation, replacement, stale revisions, protected visibility, viewer write denial, and cleanup.
- Real Playwright passed at 1280×720 and 390×844 using synthetic PostgreSQL/Auth. The test picked a GIF, verified the expense and private PNG were saved, and opened the image from the expense list. Rejected file selection did not silently submit. 49 frontend tests passed and the build passed.
- Both picker screenshots were inspected against D37/M37. The mobile sheet now starts around y=80px versus y=74px in the reference. Field styling and fixture differences remain. This change does not add manual hotel/menu photos or satisfy the full 106-reference audit.
