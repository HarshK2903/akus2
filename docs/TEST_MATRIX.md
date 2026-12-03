# TEST MATRIX

Feature complete only UI+API+authorization+DB+audit+errors+relevant edge tests work. Unit: normalization, duration/progress, threshold, date/calendar, AY/eligibility/joining, deadline/buffer, roles, transitions, quota, URL, metadata, transfer. Boundaries: 74.99/75%, 4/8/12 weeks, June30/July1, exact cutoff, leap year, null exam, zero capacity. Real isolated PostgreSQL integration: FK/unique/active canonical, no duplicate annual credit, rollback, reservations/reduction/last-seat race, concurrent certificate and extension, transfer, roles/delegations, separation, history/import. API: unauthenticated/wrong roster/role/dept/self/stale/duplicate/invalid transition/fields/upload/expiry/provider. Frontend: route, loading/empty/error, forms, year selector/sidebar, role navigation, applications/quotas/compliance/certificates/extensions/history. No test-only login bypass in operational build.

Playwright E2E required scenarios:
1. Admin authenticates, creates department/year/staff/teaching/roles, checks obligations.
2. Faculty imports course, drafts/submits, seat held, DRC recommendation, HoD approval confirms seat.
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

The isolated Playwright workflow suite contains cases covering journeys 2, 3, 4, 12 and 13. The suite was typechecked and four tests were discovered. None of the 14 signed-in journeys has passed on the assembled installation here. The remaining journeys need additional browser coverage. The per-case SQL and unit evidence and remaining checks are in EDGE_CASE_REGISTER.md.
