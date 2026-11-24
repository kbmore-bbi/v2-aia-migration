# V20 integration and deployment

This source update is based on CodeCommit develop `27c27a39a7dc0f0529cf06e445bfaf5bda0eaef2`, retaining the previously reconciled changes from Kalyani, Ajith and Abhishek. The package manifest identifies the final packaged source and verification status; do not infer branch synchronization from an older ZIP name.

Read `V20-RESULTS.json` for measured acceptance results and limitations. Performance targets are acceptance criteria, not new timeout settings. A successful plan boundary is different from a generated/compiled mapping. Offline tests, local native Snowflake execution and deployed SPCS/OAuth execution are recorded separately.

## Applying the package

Copy `files/` over the existing checkout. Preserve existing environment files, credentials and omitted root scripts. The package is cumulative source with only the five previously changed root scripts included, following the requested delivery convention. It excludes environment files, credentials, dependencies, caches, builds and earlier ZIPs. Public CA certificates required by the Docker builds are included; private keys are excluded. Check every included file against `MANIFEST.json`.

## Deployment

1. Keep existing client environment and secret settings. V20 adds no variable or new OAuth login. Worker housekeeping remains on service identity; user work remains on delegated OAuth.
2. V20 adds no new table, migration, procedure, grant or native-agent specification, so these new Python tools need no additional bootstrap step. Preserve the existing Deep migration chain and native mapping-agent synchronization in CI. When that workflow runs bootstrap against your externally managed semantic pipeline, retain `--preserve-semantic-registry` and the existing semantic namespace/object arguments; do not regenerate its published semantic assets.
3. Rebuild API and Deep worker from the same source. Deploy matching frontend/API/Auto-map/Deep worker images together to preserve the earlier cumulative contracts. The new `resolve_source_scope` and `read_mapping_graph` tool definitions deploy with the Python worker image, not as separate Snowflake agents.
4. Do not copy DEV acceptance schemas, test mappings, private local harnesses, request captures or local connection settings into the client environment. Do not reset slots/quarantines, regenerate semantics, replay failed client jobs or modify client mappings as part of this installation.
5. Check deployed capabilities for the two new tools. Exercise a known saved-SQL question, a project-based natural-language plan, an ambiguous estate question with two discovered choices plus Other, and implementation of the saved plan. Check model submissions, confidence, scalar expressions, SQL compile/preview and save/reopen.

The implementation preserves the previous Auto-map, SQL-upload, publication, administration and Deep authentication changes. It does not change CI/CD workflows. Agent-spec hashes remain governed by the checked-in manifest and the existing bootstrap deployment path.

## Verified result and current limits

The real API/job/worker test found the Loan Income sources from the natural-language request, preserved the requested CASE choice in the plan, and implemented mapping 8202 with four source-agent calls and two transformation-agent calls. All 33 saved definitions have positive estimated confidence (44.1–88%). Reopening the saved snapshot, SELECT compilation and the three-row synthetic preview passed: Automatic/Manual were correct and the other 32 output fields matched the fixture. No business source/target rows were written or mapping published. The implementation reused its plan and made no further supervisor discovery/model calls.

Planning took 354.79 seconds and implementation 347.46 seconds in the local native test with fresh worker connections. This does not meet the planning performance target. Source discovery is bounded and repeated research is removed, but checkpoint/control persistence and finalization remain material costs. Do not describe this as an under-180-second or deployed-SPCS acceptance.

The SQL tab now shows a brief status and a View in AI Assistant action. Response summaries, warnings and compiler-binding explanations go to the existing assistant conversation. An unchanged reopened mapping can display its exact retained compiler SQL while metadata loads; that display baseline does not authorize execution or replace a current validation receipt. Real authored changes stop reuse. Concurrent Values readers share the same in-flight caller-scoped request. Browser inspection confirmed 33 mappings and numeric confidence; browser access ended before the final compact SQL-status visual recheck.

The late catalog-list response also preserves an already loaded contract for the same selected target, rather than resetting its columns. Preview formatting now recognizes the supported CASE/TRY_TO_BOOLEAN and numeric/timestamp cast forms without changing literal text or silently authorizing unknown bindings.
