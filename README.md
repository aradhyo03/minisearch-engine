# MiniSearch — Technical Architecture & Feature Specification

MiniSearch is a client-side, multi-corpus, multi-user local search engine architected for deterministic document indexing, ranked query evaluation, index inspection, and query analytics directly in the browser. It partitions all workspace state by user identity in `localStorage`, preserves persisted user state across session transitions without destructive resets on log-out, and initializes new or guest environments in a zero-seed state devoid of pre-built corpora or sample text fixtures.

---

## System Architecture & State Management

### Client-Side Persistence & Account-Scoped Partitioning
MiniSearch stores workspace state locally in browser `localStorage` rather than relying on a server-side database, isolating data across distinct user accounts and unauthenticated guest sessions.

* **Key Namespace Isolation**
  * Authenticated accounts map to deterministic, account-scoped keys (`minisearch_ws_user_<email>`), preventing cross-account state leakage on shared browsers.
  * Unauthenticated browsing maps to an isolated guest key (`minisearch_ws_guest`).
* **Non-Destructive Session Lifecycle**
  * Logging out clears only the active authenticated session pointer, transitions the active workspace context to `minisearch_ws_guest`, and routes to the `home` view in a logged-out state when initiated from a sub-page (`Workspace`, `Index`, or `Analytics`).
  * Saved `minisearch_ws_user_<email>` payloads are never deleted or clobbered on log-out; signing back into that account re-hydrates the existing workspace state (corpora, documents, ingestion health, index state, search history, and analytics).
  * Initialization seeds only when no prior `localStorage` entry exists for the active key, and with all sample/demo corpora purged, uninitialized accounts and guest sessions start with zero pre-built documents.

### Authentication & Routing Model
MiniSearch coordinates identity flows and view state across `home`, `Workspace`, `Index`, and `Analytics`.

* **Sign-In / Sign-Up & Google OAuth Flow**
  * Supports credentialed sign-in/sign-up as well as Google authentication launched via `window.open` and synchronized back to the opener window using `postMessage` origin/payload handling.
* **Context-Aware Header & Account Controls**
  * The `home` view omits the full top navigation bar and standalone display toggle, keeping the account button at the top right without a status indicator dot.
  * Clicking the account icon on `home` opens the account pop-out menu when signed in, or prompts the user to log in or sign up when signed out.
  * Inside the account pop-out menu, users can access the `Dark` / `Light` display mode toggle and trigger `Log Out`.

---

## Core Features & Technical Mechanics

### 1. Staged Upload Queue & Multi-Corpus Ingestion Pipeline
A two-phase document ingestion flow inside the upload modal supporting file picker selection, directory/folder selection, and drag-and-drop into either a newly named corpus or an existing corpus.

* Selecting files, choosing a folder, or dropping files/folders into the drop target stages items in a local pending queue inside the modal rather than immediately indexing them.
* The staged queue renders in a compact format displaying item counts, file names or relative paths, file sizes, and controls to remove individual items prior to submission.
* The `Upload` action remains inactive/non-submitting until files are queued; clicking `Upload` commits the queued files to the selected target (`Create New Corpus` with its corpus name or `Update Present Corpus`), clears the staging queue, updates ingestion health metrics, surfaces full documents for reading, and persists the updated workspace state.

### 2. Deterministic Search Engine, Query Parsing & Ranking
A local query evaluation and ranking pipeline operating over indexed corpus documents in memory/state.

* Parses incoming queries to support `OR` and `AND` boolean term evaluation alongside quoted exact-phrase matching against indexed document content.
* Evaluates matches deterministically, applies typo tolerance/suggestions for near matches, orders results according to the active sort criterion, and extracts contextual text snippets alongside document metrics such as word counts.

### 3. Search Index Inspection
A dedicated `Index` view exposing the internal structure and contents of the active workspace's search index.

* Reads directly from the current workspace's indexed documents and term/corpus structures to let users inspect what has been indexed without external API calls or backend round-trips.

### 4. Query Analytics & Telemetry
A dedicated `Analytics` view surfacing search execution history and query metrics for the active workspace.

* Records search queries and related workspace search metrics into the active workspace's persisted state as queries run, rendering aggregated activity and analytics in the `Analytics` view.
