# Manual hotel and menu photo checkpoint

D39/M39 and D43/M43 now have working optional photo pickers. Lodging and food share the same input as receipts and use the existing guarded attachment store. Photo writes commit with the entry; editing without a photo preserves all existing images, and adding one keeps any imported or earlier images. GIF/WebP are converted to a bounded still PNG, while PNG/JPEG use the existing validation. Unsupported sections cannot attach an image, and validation errors omit the uploaded bytes.

The hotel/menu forms have reference-style labels and add actions. Menu price precedes the picker, the opening and closing controls share one row, and the visited status uses a checkbox. At 390px the time inputs align even when the labels need different heights.

- Real browser checks passed on 1280×720 and 390×844 with disposable services, including WebP selection, a persisted hotel/menu record, and a protected image displayed from each entry. The initial mobile layout check caught the time-input alignment issue; its retry passed.
- The targeted backend suite passed upload normalization, accepted entry types, stale-write rejection, append preservation, and expense attachment regressions. No production data or deployment.
- Original/candidate screenshots were viewed for both responsive forms. Some height, labeling, input chrome and fixture details still differ. Keep the complete four-day journey and all-106 comparisons as separate release gates.
