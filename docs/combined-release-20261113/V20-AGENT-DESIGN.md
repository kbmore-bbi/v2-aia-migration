# Deep Agent V20: orientation, tools and execution

This implementation extends the existing Deep runtime, capability registry, Workbench services and run-knowledge store. It preserves the existing Auto-map pipeline and user/service authentication separation. It introduces no metadata table, environment variable, native agent dependency, warehouse increase or context-limit increase.

## What the comparison with coding assistants establishes

Snowflake documents CoCo's `SnowflakeObjectSearch` as discovery by intent, including names, columns and descriptions, and `SnowflakeSqlExecute` as a permission-checked SQL tool with caching, token refresh and large-result offloading. That does not establish that CoCo's private search implementation is available to this application's worker. V20 uses the application's existing authorized catalog, semantic, FIR and saved-graph services; it does not claim to install CoCo or copy its internal tools.

Claude Code documents an adaptive gather-context → act → verify loop. LangChain describes Deep Agents as a harness supplying planning, context storage, delegation and memory. Those facilities do not themselves know a customer's source estate. Here the important differences are the quality of orientation, the specificity of tools, the amount of repeated context and the cost of durable operations between decisions.

In this workspace, Codex can search/read code, run commands and tests, inspect Git state and research documentation. Snowflake access in the acceptance harness comes from this workspace's configured native DEV connection. Neither an assistant's model nor its tool names imply universal account access or knowledge of unknown business tables.

Sources checked on November 24, 2026:

- https://docs.snowflake.com/en/user-guide/cortex-code/tools
- https://code.claude.com/docs/en/how-claude-code-works
- https://docs.langchain.com/oss/python/deepagents/overview

## Implemented execution behavior

1. Resolve a named project with a filtered, exact-match-first, paginated lookup. This does not rank projects as precedents or aggregate every mapping's dashboard counts.
2. Resolve the business source estate independently using explicit source selections, project source configuration, accessible saved graphs, linked projects and published semantic metadata. A bounded schema inventory is a last resort. The application's metadata database is not an implicit source choice.
3. Keep catalog candidates, inspected contracts, historical source-role proposals and selected inputs separate. An omitted precedent-search argument may inherit explicit selections; an empty list deliberately inherits nothing.
4. Read saved graphs before migration preparation. The summary includes driver, sources, saved-version provenance, complete fitting joins/CTEs/filters, SQL and column rules in one bounded response. Included and deferred sections are explicit; larger records remain available by section. Larger SQL/CTE records are retrieved as whole sections; an oversized record is deferred, never cut. Partial source inventories cannot silently become a complete proposed graph.
5. Inspect exact current contracts. A historical source proposal becomes eligible for preparation only when the entire required current set has been verified. Conflicting proposed designs remain alternatives.
6. Prepare evidence with current-project precedent context consistently, avoiding a second full preparation merely to add that same project. Existing FIR, semantics, Values, CTE and custom-rule behavior remains in the pipeline.
7. Build and check the structured plan, then run the existing implementation workflow from its saved checkpoint. Explicit Plan mode retains its implementation approval action. Publication remains separate.

Natural-language requests can discover inputs without exact object names when project/history or caller-visible metadata identifies them. The agent cannot infer an estate for which no authorized evidence exists. A target's location does not prove where the sources live.

## Ambiguity and questions

A source-scope result with two genuine alternatives returns immediately to the main-chat question, rather than spending more model turns rephrasing discovery. Choices contain the discovered identities and provenance. The existing chat component appends **Other**, which opens a text entry. No option is recommended when the only evidence is an equally strong schema-name match.

A selected option is checked against the retained candidates and current authorization. It resumes source research, rather than trying to resume a migration checkpoint that does not yet exist. A typed alternative is guidance for fresh verification, not authorization to read another estate. If no candidate was verified, the result states the missing database/schema instead of inventing two choices.

## Limits and recovery

- At most eight scopes per table-discovery batch, 24 discovery SQL operations and two broad batches per run. Schema inventory shares the broad allowance.
- Compatible searches share set-based database queries with per-term limits. Single and batch tools use the same implementation. Cache keys include scope, authorization, strategy, limit and evidence revision.
- A failed broad strategy is remembered by scope and query strategy. Rewording cannot repeat it; a narrower exact lookup remains possible.
- Negative coverage, verified evidence, source proposals, failed strategies and meaningful-progress/repair counters are persisted in existing run knowledge and recovered under the same authority.
- Model decisions count as progress only when they add applicable evidence, resolve a scope/gap, improve validation or complete an operation. Narration, todo edits, spending budget and duplicate reads do not renew progress. Counting also occurs inside a graph invocation, after the decision's tool receipts return.
- Technical preparation failures remain failed jobs with controlled categories and diagnostic references; the worker no longer recasts them as successful review results.
- Mandatory model-attempt receipts commit before dispatch. The persistence barrier checks for failure after its last queue item drains. A failed receipt prevents submission.
- Service connection cleanup waits for active I/O before closing that session, within a bounded caller wait. It does not concurrently close or reuse a live session. Existing uncertain-write and lease safeguards remain.
- Existing OAuth revocation/rotation semantics remain. Repeated guard reads reuse a managed service connection; user SQL/REST work stays on the initiating user's delegated identity.

## Specialist output handling

The transformation adapter accepts the deployed Workbench rule envelope, nested text blocks and prose surrounding a complete JSON object. Malformed numeric metadata on one rule cannot discard valid siblings. Missing/malformed rules get one focused format repair for only those targets, charged to the existing submission allowance. A transport timeout is not a format failure and never triggers replay. Safe failure logs retain a provider thread reference and response shape/size, not unrestricted payloads or tokens.

Source and transformation agents retain their existing deployed specifications. New Deep tool contracts and instructions are Python worker code and ship with the matching image.

## Additional defects found by native acceptance

The live source agent returned an intentional NULL with `mapping_mode=constant` and `transformation_classification=constant`. The contract calls that classification `value`. Normalization now accepts the equivalent constant/literal spelling. A malformed target record cannot discard valid sibling records. This changes response compatibility, not the constant's meaning.

Saved-graph retrieval and evidence preparation now preserve both the physical driving source and a saved CTE's driving-output identity. When saved SQL identifies one CTE as its outer driver and its verified physical base matches the proposed current driver, that role is carried on the proposed CTE before plan approval. An explicit conflicting driver is not overwritten. The compiler's disconnected-relation check remains unchanged: internal CTE lineage is not an invented outer join.


Native acceptance also reproduced a completed join correction being discarded at the Plan-mode boundary. Complete validated handoffs now explicitly retire the old checkpointed research request. Synchronously resolved joins revalidate the updated full candidate and proceed through the normal immutable plan checkpoint. Successful validation clears stale research findings; it does not approve implementation or replay a model call. Plan-repair counters cannot leak into a different run.


The next native implementation exposed a second response-shape issue: a model-authored suggestion used `description` instead of `message`, causing its supported NULL assignment to be discarded. Both spellings now normalize to the existing message field. Invalid optional suggestion entries produce a separate format warning while retaining the usable mapping definition. No fallback business suggestion is generated.

Project orientation retains all accessible mappings but ranks published/accepted and manually authored definitions ahead of unfinished generated working copies. Such working copies remain inspectable; they are not automatically reused as accepted transformation precedents. Published generated mappings remain eligible. An unchanged prepared CTE retains its known driving role if a model omits that field while restating the same SQL, base bindings and physical driver. Explicit conflicting flags or changed SQL are not overwritten.

The host also reuses an already server-validated plan at immediate handoff instead of repeating the same contract SQL. Execution-time bindings and immutable Plan-mode approval remain checked.


The remaining CTE-driver reproduction depended on the saved SQL wrapper: the historical helper previously inspected only standalone queries, so an `INSERT ... SELECT` lost its physical driver even though the existing upload parser already identified it correctly. Historical-driver resolution now uses that same parsed result. Active CTE closure and scoped precedent inspection use the parser's read-only query body, excluding unused CTEs without executing the saved INSERT. Native read-only preparation replay verified one driving CTE with no model submission or business DML.


Current-plan choices and current binding scope are now preserved through the handoff. A target-specific patch merges by exact target identity into the retained plan rather than replacing all other mappings. Only the current run's exact target reference can resolve a friendly prepared-evidence handle; foreign handles remain invalid. A join repair keeps the pending model choice only when target, physical driver and supporting-source set still match, then runs the normal complete-plan checks.

Planning expands CTE wildcard outputs from already verified current catalog columns, without an extra Snowflake query. It does not infer invented wildcard columns. Source-specialist parsing resolves current physical aliases, unique citation references and persisted CTE outputs through SQL-aware identifiers, preserving quoted case and self-join instance identity. Missing or ambiguous bindings remain explicit. This fixes valid note-column expressions being dropped between source selection and transformation.
