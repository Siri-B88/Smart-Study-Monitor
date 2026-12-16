
import { useEffect, useState } from "react";

import {
  BookOpen,
  Heart,
  Search,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  Leaf,
  Code2
} from "lucide-react";

import { apiRequest } from "../services/api";

import "./ReadingRoom.css";


// ==========================================
// BOOK COLLECTION
// ==========================================

const books = [
  {
    id: "small-steps",
    title: "Small Steps, Bright Days",
    category: "Productivity",
    icon: "leaf",
    color: "#759785",
    subtitle: "A gentle guide to learning",

    chapters: [
      [
        "Begin with one thing",
        "A large assignment can feel like a mountain. Instead of planning every step at once, choose one small action: open your notes, read a paragraph, or write a question. A clear beginning makes the next step easier."
      ],
      [
        "Make space for rest",
        "Learning is not measured only by time spent at a desk. Breaks give you room to notice what you understand and what you want to revisit. Stretch gently, drink water, or look out a window. Return when you are ready."
      ],
      [
        "Reflect and adjust",
        "At the end of a session, write down one idea you learned and one question you still have. This creates a useful starting point for tomorrow."
      ]
    ]
  },

  {
    id: "curious-code",
    title: "The Curious Coder",
    category: "Technology",
    icon: "code",
    color: "#8176b6",
    subtitle: "Think like a programmer",

    chapters: [
      [
        "A problem is a question",
        "Programming begins with understanding what needs to happen. Describe the input, the desired output, and a small example. You can often spot missing requirements before writing any code."
      ],
      [
        "Break it into pieces",
        "A program becomes easier to understand when each function has one clear responsibility. Imagine a library app: searching books, saving bookmarks, and displaying pages can be separate functions. Test each piece independently."
      ],
      [
        "Learn from a bug",
        "An error message is evidence, not a judgment. Read it carefully, identify the relevant line, and test one hypothesis at a time. Record the fix in your own words so you can recognize the pattern next time."
      ]
    ]
  },

  {
    id: "quiet-garden",
    title: "The Quiet Garden",
    category: "Motivation",
    icon: "flower",
    color: "#b78398",
    subtitle: "A reminder to grow at your pace",

    chapters: [
      [
        "Different seasons",
        "A garden contains plants that bloom at different times. Learning is similar: some topics feel familiar immediately, while others need repeated practice. You can appreciate your own progress without comparing it with anyone else."
      ],
      [
        "Room to grow",
        "Ask a question when something is unclear. A teacher, classmate, or trusted adult may help you see an idea differently. Asking for help is a useful learning skill."
      ],
      [
        "Notice the small things",
        "Perhaps you understand one formula better today, or you found a clearer way to explain a concept. These are meaningful changes. Give yourself permission to enjoy them and to rest."
      ]
    ]
  },

  {
    id: "little-lantern",
    title: "The Little Lantern",
    category: "Stories",
    icon: "star",
    color: "#b28b60",
    subtitle: "An original miniature story",

    chapters: [
      [
        "A light in the library",
        "Mira found a tiny lantern on the library shelf beside a handwritten note: For anyone looking for a new idea. She carried it to the reading table, where its warm glow illuminated a map of imaginary islands."
      ],
      [
        "An island of questions",
        "Each island on the map held a question. One asked how birds navigate; another asked why numbers form patterns. Mira chose the island of patterns and spent the afternoon exploring a book of puzzles with her friend."
      ],
      [
        "A place for tomorrow",
        "Before leaving, Mira drew a new island and wrote her own question on it. She returned the lantern to its shelf. The library was not a place where every answer waited ready-made; it was a place where curiosity could begin again."
      ]
    ]
  }
];


// ==========================================
// BOOK ICONS AND CATEGORIES
// ==========================================

const icons = {
  leaf: Leaf,
  code: Code2,
  flower: Sparkles,
  star: BookOpen
};

const categories = [
  "All",
  "Productivity",
  "Technology",
  "Motivation",
  "Stories",
  "Favourites"
];


// ==========================================
// MAIN READING ROOM COMPONENT
// ==========================================

export default function ReadingRoom({ token }) {

  const [records, setRecords] = useState({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  const [book, setBook] = useState(null);
  const [chapter, setChapter] = useState(0);

  const [theme, setTheme] = useState("paper");
  const [font, setFont] = useState(19);

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [savedNow, setSavedNow] = useState(false);


  // ==========================================
  // LOAD SAVED BOOKMARKS FROM POSTGRESQL
  // ==========================================

  useEffect(() => {

    let active = true;

    async function loadProgress() {

      setLoading(true);
      setError("");

      try {

        const data = await apiRequest(
          "/library/progress",
          "GET",
          null,
          token
        );

        if (active) {
          setRecords(data);
        }

      } catch (err) {

        if (active) {
          setError(err.message);
        }

      } finally {

        if (active) {
          setLoading(false);
        }

      }

    }

    loadProgress();

    return () => {
      active = false;
    };

  }, [token]);


  // ==========================================
  // SAVE BOOKMARK OR FAVOURITE
  // ==========================================

  async function save(id, changes) {

    if (busy) return false;

    setBusy(true);
    setError("");
    setMessage("");

    try {

      const data = await apiRequest(
        `/library/progress/${id}`,
        "PUT",
        changes,
        token
      );

      setRecords(previous => ({
        ...previous,
        [id]: data
      }));

      return true;

    } catch (err) {

      setError(err.message);
      return false;

    } finally {

      setBusy(false);

    }

  }


  // ==========================================
  // SAVE CURRENT BOOKMARK
  // ==========================================

  async function saveBookmark() {

    if (!book || busy || loading) return;

    const success = await save(
      book.id,
      { chapter: chapter }
    );

    if (success) {

      setSavedNow(true);

      setMessage(
        `Bookmark saved successfully! Chapter ${chapter + 1}`
      );

    }

  }


  // ==========================================
  // TOGGLE FAVOURITE
  // ==========================================

  async function toggleFavourite(bookId) {

    const currentFavourite =
      Boolean(records[bookId]?.favorite);

    const success = await save(
      bookId,
      {
        favorite: !currentFavourite
      }
    );

    if (success) {

      setMessage(
        currentFavourite
          ? "Removed from your favourites."
          : "Added to your favourites!"
      );

    }

  }


  // ==========================================
  // OPEN BOOK FROM SAVED CHAPTER
  // ==========================================

  function openBook(selectedBook) {

    if (loading || busy) return;

    const savedChapter =
      records[selectedBook.id]?.chapter ?? 0;

    const safeChapter = Math.max(
      0,
      Math.min(
        savedChapter,
        selectedBook.chapters.length - 1
      )
    );

    setBook(selectedBook);
    setChapter(safeChapter);

    setSavedNow(false);
    setMessage("");
    setError("");

  }


  // ==========================================
  // CHAPTER NAVIGATION
  // ==========================================

  function previousChapter() {

    setChapter(previous =>
      Math.max(0, previous - 1)
    );

    setSavedNow(false);
    setMessage("");

  }

  function nextChapter() {

    setChapter(previous =>
      Math.min(
        book.chapters.length - 1,
        previous + 1
      )
    );

    setSavedNow(false);
    setMessage("");

  }

  function closeBook() {

    setBook(null);
    setSavedNow(false);
    setMessage("");

  }


  // ==========================================
  // SEARCH AND CATEGORY FILTERING
  // ==========================================

  const filteredBooks = books.filter(item => {

    const matchesCategory =
      category === "All" ||
      (
        category === "Favourites"
          ? records[item.id]?.favorite
          : item.category === category
      );

    const matchesSearch =
      `${item.title} ${item.category} ${item.subtitle}`
        .toLowerCase()
        .includes(query.toLowerCase());

    return matchesCategory && matchesSearch;

  });


  // CHECK WHETHER CURRENT CHAPTER IS SAVED

  const isBookmarked =
    book !== null &&
    records[book.id]?.chapter === chapter;


  // ==========================================
  // MAIN USER INTERFACE
  // ==========================================

  return (

    <div className="little-library">

      {error && (

        <div
          className="focus-error"
          role="alert"
        >
          {error}
        </div>

      )}

      {message && (

        <p
          className="library-message"
          role="status"
        >
          {message}
        </p>

      )}


      {book ? (

        // ==================================
        // BOOK READING MODE
        // ==================================

        <section
          className={`library-reader reader-${theme}`}
        >

          <div className="library-toolbar">

            <button
              onClick={closeBook}
              disabled={busy}
            >
              <ArrowLeft size={18} />
              Bookshelf
            </button>


            <label>

              Theme

              <select
                value={theme}
                onChange={e =>
                  setTheme(e.target.value)
                }
              >

                <option value="paper">
                  Paper
                </option>

                <option value="lavender">
                  Lavender
                </option>

                <option value="night">
                  Night
                </option>

              </select>

            </label>


            <label>

              Text size

              <select
                value={font}
                onChange={e =>
                  setFont(Number(e.target.value))
                }
              >

                {[16, 19, 22, 26].map(size => (

                  <option
                    key={size}
                    value={size}
                  >
                    {size}
                  </option>

                ))}

              </select>

            </label>

          </div>


          {/* BOOK CONTENT */}

          <article style={{ fontSize: font }}>

            <small>

              {book.title} · Chapter {chapter + 1}
              {" "}of {book.chapters.length}

            </small>

            <h2>
              {book.chapters[chapter][0]}
            </h2>

            <p>
              {book.chapters[chapter][1]}
            </p>

            <div className="reading-page-number">
              — {chapter + 1} —
            </div>

          </article>


          {/* READING PROGRESS */}

          <div className="reading-progress-track">

            <div
              className="reading-progress-fill"
              style={{
                width:
                  `${(chapter + 1) /
                  book.chapters.length * 100}%`
              }}
            />

          </div>


          {/* CHAPTER CONTROLS */}

          <div className="library-toolbar">

            <button
              disabled={chapter === 0 || busy}
              onClick={previousChapter}
            >
              <ArrowLeft size={18} />
              Previous
            </button>


            {/* IMPROVED BOOKMARK BUTTON */}

            <button
              className={
                isBookmarked
                  ? "bookmark-button bookmark-saved"
                  : "bookmark-button"
              }
              disabled={busy || loading}
              onClick={saveBookmark}
            >

              {isBookmarked
                ? <BookmarkCheck size={20} />
                : <Bookmark size={20} />
              }

              {busy
                ? "Saving..."
                : loading
                  ? "Loading..."
                  : savedNow
                    ? "Bookmark saved!"
                    : isBookmarked
                      ? "Saved position"
                      : "Save bookmark"
              }

            </button>


            <button
              disabled={
                chapter === book.chapters.length - 1 ||
                busy
              }
              onClick={nextChapter}
            >
              Next
              <ArrowRight size={18} />
            </button>

          </div>


          {/* SAVED CHAPTER INFORMATION */}

          {records[book.id] && (

            <div className="bookmark-information">

              <BookmarkCheck size={18} />

              Saved reading position:
              {" "}Chapter {records[book.id].chapter + 1}

            </div>

          )}

        </section>

      ) : (

        // ==================================
        // LIBRARY BOOKSHELF
        // ==================================

        <>

          <section className="library-hero">

            <div>

              <small>
                ✦ A WORLD BETWEEN PAGES
              </small>

              <h1>The Little Library.</h1>

              <p>
                Find a quiet corner, a new idea,
                and a story worth remembering.
              </p>

            </div>


            {/* AESTHETIC BOOKSHELF ILLUSTRATION */}

            <svg
              viewBox="0 0 280 160"
              aria-hidden="true"
            >

              <circle
                cx="175"
                cy="65"
                r="57"
                fill="#fff4d8"
              />

              <rect
                x="30"
                y="125"
                width="225"
                height="9"
                rx="4"
                fill="#a88e85"
              />

              {[0, 1, 2, 3, 4, 5].map(n => (

                <g key={n}>

                  <rect
                    x={45 + n * 22}
                    y={43 + n % 3 * 10}
                    width="19"
                    height={82 - n % 3 * 10}
                    rx="3"
                    fill={[
                      "#a5bfa9",
                      "#b8a5d8",
                      "#e3b6bb",
                      "#d8b98b",
                      "#95b8bd",
                      "#b39bc3"
                    ][n]}
                  />

                  <path
                    d={`M${49 + n * 22} 65 h11
                        M${49 + n * 22} 109 h11`}
                    stroke="#fff"
                    opacity=".7"
                  />

                </g>

              ))}

              <path
                d="M220 115 Q188 65 210 65
                   Q230 76 220 115
                   M220 115 Q251 68 260 87
                   Q250 108 220 115"
                fill="#719b7d"
              />

              <path
                d="M205 107 H239 L233 125 H211Z"
                fill="#c99986"
              />

            </svg>

          </section>


          {/* SEARCH BAR */}

          <div className="library-toolbar">

            <div className="library-search">

              <Search size={18} />

              <input
                aria-label="Search books"
                placeholder="Find your next read..."
                value={query}
                onChange={e =>
                  setQuery(e.target.value)
                }
              />

            </div>

          </div>


          {/* CATEGORY FILTERS */}

          <div className="library-filters">

            {categories.map(item => (

              <button
                key={item}
                className={
                  category === item
                    ? "chosen"
                    : ""
                }
                onClick={() =>
                  setCategory(item)
                }
              >

                {item}

              </button>

            ))}

          </div>


          <h2>Explore the bookshelf</h2>

          {loading && (
            <p>Loading saved bookmarks...</p>
          )}


          {/* BOOK CARDS */}

          <div className="library-grid">

            {filteredBooks.map(item => {

              const Icon = icons[item.icon];

              const record = records[item.id];

              return (

                <article
                  className="library-book"
                  key={item.id}
                >

                  <div
                    className="library-cover"
                    style={{
                      background: item.color
                    }}
                  >

                    <small>
                      THE LITTLE LIBRARY
                    </small>

                    <Icon
                      size={52}
                      strokeWidth={1.2}
                    />

                    <h3>{item.title}</h3>

                    <span>Original short read</span>

                  </div>


                  <div className="library-book-info">

                    <small>
                      {item.category} ·
                      {" "}{item.chapters.length} chapters
                    </small>

                    <p>{item.subtitle}</p>


                    <div className="library-toolbar">

                      <button
                        disabled={loading || busy}
                        onClick={() => openBook(item)}
                      >

                        <BookOpen size={17} />

                        {record
                          ? "Continue reading"
                          : "Read"
                        }

                      </button>


                      <button
                        aria-label={`Favourite ${item.title}`}
                        aria-pressed={
                          Boolean(record?.favorite)
                        }
                        disabled={busy || loading}
                        onClick={() =>
                          toggleFavourite(item.id)
                        }
                      >

                        <Heart
                          size={19}
                          fill={
                            record?.favorite
                              ? "currentColor"
                              : "none"
                          }
                        />

                      </button>

                    </div>


                    {record && (

                      <div className="saved-book-label">

                        <BookmarkCheck size={16} />

                        Chapter {record.chapter + 1}
                        {" "}saved

                      </div>

                    )}

                  </div>

                </article>

              );

            })}

          </div>


          {filteredBooks.length === 0 && (

            <p className="muted">

              No matching books.
              Try another category or search.

            </p>

          )}

        </>

      )}

    </div>

  );

}
