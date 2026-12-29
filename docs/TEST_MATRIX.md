# TEST MATRIX

Feature complete only UI+API+authorization+DB+audit+errors+relevant edge tests work. Unit: normalization, duration/progress, threshold, date/calendar, AY/eligibility/joining, deadline/buffer, roles, transitions, quota, URL, metadata, transfer. Boundaries: 74.99/75%, 4/8/12 weeks, June30/July1, exact cutoff, leap year, null exam, zero capacity. Real isolated PostgreSQL integration: FK/unique/active canonical, no duplicate annual credit, rollback, reservations/reduction/last-seat race, concurrent certificate and extension, transfer, roles/delegations, separation, history/import. API: unauthenticated/wrong roster/role/dept/self/stale/duplicate/invalid transition/fields/upload/expiry/provider. Frontend: route, loading/empty/error, forms, year selector/sidebar, role navigation, applications/quotas/compliance/certificates/extensions/history. No test-only login bypass in operational build.

Playwright E2E required scenarios:
1. Admin authenticates, creates department/year/staff/teaching/roles, checks obligations.
2. Faculty imports course, drafts/submits, seat held, one approval by the DRC Head or HoD confirms seat, the other reviewer is informed.
3. DRC or HoD rejects, seat released and history retained.
4. DRC own app routes directly HoD, no self-review.
5. Approved participation, isolated genuine test evidence, single DRC/HoD verification, annual/Silver recalculation.
6. Two distinct four-week certificates, 50 then 100%.
7. Historical AY buffer upload and original-year credit, no double annual credit.
8. Timely extension decision/history and late block.
9. Transfer pending, destination review, origin quota release/consumption.
10. DRC becomes Acting HoD after review, can finalize same case, role history/no self.
11. Verified certificate manually rejected, all affected compliance recalculated, quota retained.
12. Principal report drilldown, unauthorized mutation denied.
13. Minimal isolated import validate/preview/commit/re-import no duplicates.
14. AY rollover preserves old records and authorized outstanding actions, new obligation independent.

Capture representative screenshots 1440, 1024, 768, 390; inspect header/sidebar/year/nav/tables/forms/reviews/dashboard/empty/dialogs/mobile. Run axe plus keyboard/dialog/drawer focus, announcements, contrast, reduced motion, zoom. Live integration checks real PostgreSQL, Google OIDC, supported course retrieval and official cert link where credentials/permissions available. Mock tests prove internal logic only, not real provider availability or live account sign-in. Actual results in TEST_RESULTS, never fabricate.

## Execution status

Native Chromium executed 15 public, signed-in and page-inventory tests plus 16 mutation tests (11 general, one rollover and four certificate) across the three disposable databases. All 31 passed with zero skips. The general workflows cover the 14 journeys below together with the rollover and certificate cases. The certificate cases exercised scanned synthetic PDFs and reviewer decisions. Session creation, genuine issuer verification and account-holder sign-off require institutional participation. The edge register records narrower database assertions.

| Master journey | Playwright entry point | Required records or execution |
|---|---|---|
| 1 | institution.spec.ts | Admin and Principal sessions, new authorized records, eligible provisioned year. The effective year creation/activation boundary is also exercised by the native runner and journey 14. |
| 2, 3, 4 | application.spec.ts | One approval by the DRC Head, notice to the HoD, refused second approval from an open page, later rejection by the HoD, and direct DRC rejection. The full native run fetched official NPTEL and SWAYAM previews. Faculty and DRC used the preview import form. Focused offline regressions reuse an isolated catalogue entry. |
| 5, 6, 7, 11 | certificates.spec.ts | Disposable scanner and automatically prepared independent cases. Genuine private documents are a separate institutional gate. |
| 8, 10 | authority-deadlines.spec.ts | Timely and expired records, pending DRC case, time-limited HoD appointment. The native browser harness prepares dedicated records. |
| 9 | transfer-rollover.spec.ts | Waiting case and distinct destination HoD, who decides without a DRC Head there. The native harness creates these isolated records. |
| 12, 13 | oversight-import.spec.ts | Principal drilldown and administrative write denial, single-record import and duplicate prevention. Native HTTP also exercises CSV and XLSX. |
| 14 | transfer-rollover.spec.ts | Separate isolated database with a planned year ready to activate, eligible faculty and timely outstanding participation from the ending year. |
