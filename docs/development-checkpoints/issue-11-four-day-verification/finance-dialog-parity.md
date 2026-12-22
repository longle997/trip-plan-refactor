# Finance dialog parity checkpoint

D37/D38 and M37/M38: the expense and contribution forms now use the existing workspace sheet behavior, a white surface, a quiet blurred overlay and a centered 460px desktop panel. The contribution fields follow the reference order: member, amount, kind, date. No amount calculations, defaults, required permissions, linked-activity behavior, or save/delete rules changed.

- The desktop regression failed on the previous 512px width. The updated dialogs passed geometry, visible form order, keyboard close and focus return at 1280×720. Mobile passed these checks at 390×844 with 44px form controls and in-app navigation; its initial direct-navigation run timed out after a transient local Auth response and was retried.
- Four screenshots were reviewed side by side against the references with synthetic data. The mobile expense sheet is still shorter because manual protected receipt attachment is absent. Other differences are fixture content, form copy, required/optional markers, input browser affordances, and the preserved contribution default. This is not pixel-identical.
- The complete finance functional journey and final 106-reference comparison are still separate verification gates. This checkpoint does not signify release readiness or deployment.
