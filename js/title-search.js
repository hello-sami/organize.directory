// Title Search Functionality
document.addEventListener("DOMContentLoaded", function () {
     initTitleSearch();
});

// Title search index - will hold all searchable titles
let titleIndex = [];

// "loading" until the index has been fetched (or given up on), then "ready"
// (the real index) or "unavailable" (it couldn't be loaded, so nothing is searchable).
let indexStatus = "loading";
let indexLoaded = Promise.resolve(); // settles once the index is in place
let activeInput = null; // the search box on this page
let searchStatus = null; // visually hidden live region that says what the dropdown shows

// Initialize the title search functionality
function initTitleSearch() {
     // Setup the search UI
     setupSearchUI();

     // The index is only fetched once someone uses the search box (see
     // ensureIndexLoaded), so a visit that never searches doesn't pay for it.
     // The one exception: the browser put text back in the box (back button,
     // reload), so that text should be searched now.
     if (activeInput && activeInput.value.trim()) ensureIndexLoaded();
}

// Start loading the search index the first time it's needed; later calls get
// the same promise. Whatever was typed while it loaded gets searched as soon as
// it arrives, instead of staying on "Loading…" or "No matches found".
let indexRequested = false;
function ensureIndexLoaded() {
     if (!indexRequested) {
          indexRequested = true;
          indexLoaded = loadSearchIndex().then(function () {
               if (activeInput && activeInput.value.trim()) {
                    handleSearchInput({ target: activeInput });
               }
          });
     }
     return indexLoaded;
}

// Jump to the top result for whatever is typed right now.
async function openTopResult(searchInput, searchResults) {
     // Wait for the index (starting it if the box was never focused, e.g. a
     // click on "Go"), so a quick Enter works.
     await ensureIndexLoaded();
     // Results are debounced; refresh them for what's typed right now so a
     // quick Enter doesn't open the top hit for an earlier query.
     handleSearchInput({ target: searchInput });
     // One letter matches almost anything ("x" would open New Mexico), so Enter
     // only jumps once there are at least two; before that the list just shows.
     if (searchInput.value.trim().length < 2) return;
     const first = searchResults.querySelector("a.title-search-result");
     if (first) window.location.href = first.getAttribute("href");
}

// Setup the search UI elements
function setupSearchUI() {
     // Detect the page by which mount point is present rather than a body
     // class. The location page provides an empty #location-search-section
     // for us to fill; the homepage ships a static #site-search form we wire
     // onto directly.
     const locationMount = document.getElementById("location-search-section");
     const existingInput = document.getElementById("site-search");

     let searchContainer, searchInput, searchResults;

     if (existingInput && !locationMount) {
          // Avoid double-initialization
          if (document.getElementById("title-search-results")) return;

          searchInput = existingInput;
          const form = existingInput.closest("form") || existingInput;

          // The form has overflow:hidden, which would clip an absolutely
          // positioned dropdown. Wrap it in a positioned container and place
          // the results outside the form so they render fully.
          const wrapper = document.createElement("div");
          wrapper.className = "title-search-wrapper";
          wrapper.style.position = "relative";
          form.parentNode.insertBefore(wrapper, form);
          wrapper.appendChild(form);

          searchResults = document.createElement("div");
          searchResults.id = "title-search-results";
          searchResults.className = "title-search-results";
          wrapper.appendChild(searchResults);

          searchContainer = wrapper;

          // Submitting (Enter or the "Go" button) jumps to the top result.
          form.addEventListener("submit", function (event) {
               event.preventDefault();
               openTopResult(searchInput, searchResults);
          });
     } else {
          // Location page: inject our own input/results into its mount point.
          if (!locationMount) return;
          if (document.getElementById("title-search-container")) return;

          searchContainer = document.createElement("div");
          searchContainer.id = "title-search-container";
          searchContainer.className = "title-search-container";

          searchInput = document.createElement("input");
          searchInput.type = "text";
          searchInput.id = "title-search-input";
          searchInput.className = "title-search-input";
          searchInput.placeholder = "Search states, cities, or issues";
          searchInput.setAttribute("aria-label", "Search states, cities, or issues");

          searchResults = document.createElement("div");
          searchResults.id = "title-search-results";
          searchResults.className = "title-search-results";

          searchContainer.appendChild(searchInput);
          searchContainer.appendChild(searchResults);

          locationMount.appendChild(searchContainer);

          // No form here, so Enter needs its own handler (same as the homepage).
          searchInput.addEventListener("keydown", function (event) {
               if (event.key !== "Enter") return;
               event.preventDefault();
               openTopResult(searchInput, searchResults);
          });
     }

     activeInput = searchInput;

     // The dropdown appears visually, but a screen reader isn't told about it.
     // This hidden polite status says how many matches there are.
     searchStatus = document.createElement("div");
     searchStatus.className = "skip";
     searchStatus.setAttribute("role", "status");
     searchContainer.appendChild(searchStatus);

     // Shared wiring for whichever input/results we ended up with
     const onInput = debounce(handleSearchInput, 300);
     searchInput.addEventListener("input", onInput);
     // Start fetching the index as soon as the box is focused (or typed in, for
     // autofill), well before the 300 ms search delay ends.
     searchInput.addEventListener("focus", ensureIndexLoaded);
     searchInput.addEventListener("input", ensureIndexLoaded);

     document.addEventListener("click", function (event) {
          if (!searchContainer.contains(event.target)) {
               searchResults.style.display = "none";
          }
     });

     // Keyboard: Down from the box moves into the results, Up/Down move through
     // them (Down from the last wraps to the first), Up from the first goes back
     // to the box, Escape closes the list.
     // The results stay ordinary links, so Enter on one opens it.
     const isOpen = () => searchResults.style.display === "block";
     const links = () =>
          Array.from(searchResults.querySelectorAll("a.title-search-result"));
     const close = () => {
          // A search still waiting out its delay would reopen the list we just closed.
          onInput.cancel();
          searchResults.style.display = "none";
          searchStatus.textContent = "";
          searchInput.focus();
     };

     searchInput.addEventListener("keydown", function (event) {
          if (event.key === "ArrowDown" && isOpen() && links().length) {
               event.preventDefault();
               links()[0].focus();
          } else if (event.key === "Escape" && isOpen()) {
               // Close the list first; a second Escape clears a type=search box.
               event.preventDefault();
               close();
          }
     });

     searchResults.addEventListener("keydown", function (event) {
          const all = links();
          const i = all.indexOf(document.activeElement);
          if (event.key === "Escape") {
               event.preventDefault();
               close();
          } else if (event.key === "ArrowDown" && i !== -1) {
               event.preventDefault();
               all[(i + 1) % all.length].focus(); // wraps: last goes to first
          } else if (event.key === "ArrowUp" && i !== -1) {
               event.preventDefault();
               (i > 0 ? all[i - 1] : searchInput).focus();
          }
     });
}

// Load the title index from the JSON file the build writes (npm run build)
async function loadSearchIndex() {
     try {
          const response = await fetch("/data/title-index.json");

          // Use it only if it really is a list of { title, url } entries.
          if (response.ok) {
               const data = await response.json();
               const usable = Array.isArray(data)
                    ? data.filter(
                           (item) =>
                                item &&
                                typeof item.title === "string" &&
                                typeof item.url === "string",
                      )
                    : [];
               if (usable.length) {
                    titleIndex = usable;
                    indexStatus = "ready";
                    return;
               }
          }
     } catch {
          // Offline or unreadable: fall through to "unavailable".
     }

     titleIndex = [];
     indexStatus = "unavailable";
}

// Handle search input
function handleSearchInput(event) {
     const query = event.target.value.trim().toLowerCase();
     const resultsContainer = document.getElementById("title-search-results");

     // Clear results if query is empty
     if (query.length === 0) {
          resultsContainer.style.display = "none";
          if (searchStatus) searchStatus.textContent = "";
          return;
     }

     // Index still on its way: say so rather than claiming there are no matches.
     if (indexStatus === "loading") {
          resultsContainer.replaceChildren();
          const loading = document.createElement("div");
          loading.className = "no-results";
          loading.textContent = "Loading…";
          resultsContainer.appendChild(loading);
          resultsContainer.style.display = "block";
          if (searchStatus) searchStatus.textContent = "Loading results.";
          return;
     }

     // Filter titles based on query. Names that start with the query come
     // first, then names with a word that starts with it ("Portland" before
     // "Shreveport"), then anything else that merely contains it. Within each
     // group the index order (states, cities, issues) is kept.
     const wordStart = new RegExp("(^|[^a-z0-9])" + escapeRegExp(query));
     const rank = (title) => {
          const t = title.toLowerCase();
          if (t.startsWith(query)) return 0;
          return wordStart.test(t) ? 1 : 2;
     };
     const results = titleIndex
          .filter((item) => item.title.toLowerCase().includes(query))
          .map((item, i) => ({ item, i, r: rank(item.title) }))
          .sort((a, b) => a.r - b.r || a.i - b.i)
          .map((x) => x.item)
          .slice(0, 10); // Limit to 10 results for performance

     // Display results
     resultsContainer.replaceChildren();
     if (results.length > 0) {
          results.forEach((result) => {
               const resultItem = document.createElement("a");
               // Link to the clean URL: Pages answers "/cities/x.html" with a 308
               // to "/cities/x", so the .html form costs an extra round trip.
               resultItem.href = result.url.replace(/\.html$/, "");
               resultItem.className = "title-search-result";

               const titleDiv = document.createElement("div");
               titleDiv.className = "result-title";
               appendHighlightedText(titleDiv, result.title, query);

               const typeDiv = document.createElement("div");
               typeDiv.className = "result-type";
               // Topic pages are called "issues" on the site.
               const TYPE_LABELS = { topic: "Issue", location: "City" };
               const typeLabel = result.type || "Page";
               typeDiv.textContent =
                    TYPE_LABELS[typeLabel] ||
                    typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1);

               resultItem.append(titleDiv, typeDiv);
               resultsContainer.appendChild(resultItem);
          });
     } else {
          const noResults = document.createElement("div");
          noResults.className = "no-results";
          if (indexStatus === "unavailable") {
               // No index at all: "no matches" would be misleading, so say search
               // is down and point at the lists that don't need it.
               noResults.append("Search isn't available right now. Try ");
               const browse = document.createElement("a");
               browse.href = "/location";
               browse.textContent = "browsing by state";
               noResults.append(browse, ".");
          } else {
               noResults.textContent = "No matches found";
          }
          resultsContainer.appendChild(noResults);
     }
     resultsContainer.style.display = "block";
     if (searchStatus) {
          searchStatus.textContent =
               results.length === 0
                    ? indexStatus === "unavailable"
                         ? "Search isn't available right now."
                         : "No matches found."
                    : results.length === 1
                      ? "1 match. Press down arrow to move to it."
                      : results.length + " matches. Press down arrow to move through them.";
     }
}

// Escape regex metacharacters in user-supplied query
function escapeRegExp(str) {
     return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Build text with matching substrings wrapped in <span class="highlight"> nodes.
// All segments are added via textContent, so there's no HTML injection path.
function appendHighlightedText(parent, text, query) {
     if (!query) {
          parent.textContent = text;
          return;
     }
     const regex = new RegExp(`(${escapeRegExp(query)})`, "gi");
     const parts = text.split(regex);
     parts.forEach((part, i) => {
          if (i % 2 === 1) {
               // Odd indices are matches because of the capture group
               const span = document.createElement("span");
               span.className = "highlight";
               span.textContent = part;
               parent.appendChild(span);
          } else if (part) {
               parent.appendChild(document.createTextNode(part));
          }
     });
}

// Debounce function to prevent excessive processing during typing
function debounce(func, delay) {
     let timeout;
     const debounced = function () {
          const context = this;
          const args = arguments;
          clearTimeout(timeout);
          timeout = setTimeout(() => func.apply(context, args), delay);
     };
     debounced.cancel = () => clearTimeout(timeout);
     return debounced;
}
