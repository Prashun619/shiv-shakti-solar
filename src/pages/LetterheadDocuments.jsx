import { useEffect, useRef, useState } from "react";
import {
  Home, Pencil, Trash2, Printer,
  Bold, Italic, Underline, Strikethrough,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  List, ListOrdered, Indent, Outdent,
  Undo2, Redo2, Baseline, Highlighter,
} from "lucide-react";
import DOMPurify from "dompurify";
import {
  getSavedLetterheads,
  saveLetterhead,
  deleteSavedLetterhead,
} from "../services/letterheadService";

const company = {
  name: "SHIV SHAKTI SOLAR ENERGY",
  address:
    "Ward No. 7, In front of Stadium, Nowgong, Distt.: Chhatarpur (MP) - 471201",
  mobile: "9406731278, 9015851961",
  email: "shivshaktienergies01@gmail.com",
  gstin: "23BECPD8921G1ZV",
};

export default function LetterheadDocuments({ currentUser }) {
  const editorRef = useRef(null);
  const savedSelectionRef = useRef(null);

  const [activeTab, setActiveTab] = useState("letterhead");
  const [title, setTitle] = useState("");
  const [activeRecordId, setActiveRecordId] = useState(null);
  const [savedLetterheads, setSavedLetterheads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [showLetterheadForm, setShowLetterheadForm] = useState(false);
  const [pendingEditorContent, setPendingEditorContent] = useState("");

  useEffect(() => {
    if (currentUser?.role !== "Admin") return;

    let mounted = true;

    const loadLetterheads = async () => {
      try {
        setLoading(true);
        setError("");

        const records = await getSavedLetterheads();

        if (mounted) {
          setSavedLetterheads(records);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "Unable to load saved letterheads.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadLetterheads();

    return () => {
      mounted = false;
    };
  }, [currentUser]);

  useEffect(() => {
    if (showLetterheadForm && editorRef.current) {
      editorRef.current.innerHTML = DOMPurify.sanitize(
        pendingEditorContent || ""
      );
    }
  }, [showLetterheadForm, pendingEditorContent]);
  const refreshLetterheads = async () => {
    const records = await getSavedLetterheads();
    setSavedLetterheads(records);
  };

  const captureEditorSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();

    if (!editor || !selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);

    if (editor.contains(range.commonAncestorContainer)) {
      savedSelectionRef.current = range.cloneRange();
    }
  };

  const restoreEditorSelection = () => {
    const editor = editorRef.current;
    const range = savedSelectionRef.current;

    if (!editor || !range) {
      editor?.focus();
      return;
    }

    if (
      !editor.contains(range.startContainer) ||
      !editor.contains(range.endContainer)
    ) {
      editor.focus();
      return;
    }

    editor.focus();

    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const formatDocument = (command, value = null) => {
    restoreEditorSelection();

    if (command === "fontSize") {
      document.execCommand("styleWithCSS", false, false);
      document.execCommand("fontSize", false, "7");

      editorRef.current
        ?.querySelectorAll('font[size="7"]')
        .forEach((fontElement) => {
          const span = document.createElement("span");
          span.style.fontSize = `${value}pt`;

          while (fontElement.firstChild) {
            span.appendChild(fontElement.firstChild);
          }

          fontElement.replaceWith(span);
        });

      captureEditorSelection();
      return;
    }

    document.execCommand("styleWithCSS", false, true);
    document.execCommand(command, false, value);
    captureEditorSelection();
  };


  const printDocument = () => {
    window.print();
  };

  const createNewLetterhead = () => {
    setTitle("");
    setActiveRecordId(null);
    setPendingEditorContent("");
    setNotice("");
    setError("");
    setActiveTab("letterhead");
    setShowLetterheadForm(true);
  };

  const openLetterhead = (record) => {
    setTitle(record.title || "");
    setActiveRecordId(record.id);
    setPendingEditorContent(record.content || "");
    setNotice("");
    setError("");
    setActiveTab("letterhead");
    setShowLetterheadForm(true);
  };

  const handleDelete = async (record) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${record.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError("");
      setNotice("");

      await deleteSavedLetterhead(record.id);
      await refreshLetterheads();

      if (activeRecordId === record.id) {
        setActiveRecordId(null);
      }

      setNotice("Letterhead deleted successfully.");
    } catch (err) {
      setError(err.message || "Unable to delete letterhead.");
    }
  };
  const handleSave = async () => {
    const cleanTitle = title.trim();

    if (!cleanTitle) {
      setError("Please enter a title before saving.");
      return;
    }

    const content = DOMPurify.sanitize(
      editorRef.current?.innerHTML || ""
    );

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const saved = await saveLetterhead({
        id: activeRecordId,
        title: cleanTitle,
        content,
      });

      setActiveRecordId(saved.id);
      setTitle(saved.title);
      await refreshLetterheads();

      setNotice(
        activeRecordId
          ? "Letterhead updated successfully."
          : "Letterhead saved successfully."
      );
    } catch (err) {
      setError(err.message || "Unable to save letterhead.");
    } finally {
      setSaving(false);
    }
  };

  const toolbarButton =
    "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:border-blue-300 transition";

  if (currentUser?.role !== "Admin") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
        Admin access is required to open Letterhead & Documents.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <style>{`
        .letterhead-print-area {
          position: relative;
          background-image: url("/letterhead-template.png");
          background-size: 100% 100%;
          background-repeat: no-repeat;
        }

        .letterhead-editor {
          position: absolute;
          top: 255px;
          left: 52px;
          right: 52px;
          bottom: 85px;
          min-height: 0;
          overflow: auto;
          outline: none;
          overflow-wrap: anywhere;
          white-space: normal;
        }

        .letterhead-editor:empty::before {
          content: attr(data-placeholder);
          color: #94a3b8;
          pointer-events: none;
        }

        .letterhead-editor ul,
        .letterhead-editor ol {
          padding-left: 28px;
          margin: 10px 0;
        }

        .letterhead-editor ul {
          list-style: disc;
        }

        .letterhead-editor ol {
          list-style: decimal;
        }

        .letterhead-editor p {
          margin: 8px 0;
        }

        /* MOBILE A4 PREVIEW - SCREEN ONLY */
        @media screen and (max-width: 640px) {
          .letterhead-print-area {
            width: 100% !important;
            height: auto !important;
            aspect-ratio: 794 / 1123;
          }
          .letterhead-editor {
            top: 22.7% !important;
            left: 6.55% !important;
            right: 6.55% !important;
            bottom: 7.6% !important;
            font-size: 11px;
            line-height: 1.5;
          }
        }

        @page {
          size: A4;
          margin: 0;
        }

        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background-color: white !important;
            background-image: url("/letterhead-template.png") !important;
            background-size: 100% 100% !important;
            background-repeat: no-repeat !important;
          }

          body * {
            visibility: hidden !important;
          }

          .letterhead-print-area,
          .letterhead-print-area * {
            visibility: visible !important;
          }

          .letterhead-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            min-height: 297mm !important;
            margin: 0 !important;
            padding: 13mm 16mm !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background-color: white !important;
            background-image: url("/letterhead-template.png") !important;
            background-size: 100% 100% !important;
            background-repeat: no-repeat !important;
          }

          .letterhead-editor {
            min-height: 0;
            overflow: visible !important;
          }

          .letterhead-editor:empty::before {
            display: none !important;
          }

          .letterhead-no-print {
            display: none !important;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* PAGE HEADER */}
      <div className="letterhead-no-print relative overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 p-6 shadow-lg sm:p-8">
        <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-pink-400/30 blur-2xl" />
        <div className="absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-cyan-300/30 blur-2xl" />

        <div className="relative z-10">
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Letterhead &amp; Documents
          </h1>
          <p className="mt-2 text-sm text-white/90 sm:text-base">
            Create, save, edit, preview, and print company letterheads.
          </p>
          <div className="mt-4 h-1 w-20 rounded-full bg-gradient-to-r from-yellow-300 to-pink-300" />
        </div>
      </div>

      {/* TABS */}
      <div className="letterhead-no-print flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("letterhead")}
          className={`rounded-t-lg px-5 py-3 text-sm font-bold transition ${
            activeTab === "letterhead"
              ? "border-b-2 border-blue-600 bg-blue-50 text-blue-700"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
        >
          Letterhead
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("documents")}
          className={`rounded-t-lg px-5 py-3 text-sm font-bold transition ${
            activeTab === "documents"
              ? "border-b-2 border-blue-600 bg-blue-50 text-blue-700"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
        >
          Documents
        </button>
      </div>

      {activeTab === "documents" ? (
        <div className="letterhead-no-print rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <h2 className="text-xl font-bold text-slate-800">
            Document Management
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Document management will be configured later.
          </p>
        </div>
      ) : (
        <>
          {showLetterheadForm && (
            <>
              {/* TITLE AND SAVE CONTROLS */}
          <div className="letterhead-no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
              <div className="flex-1">
                <label
                  htmlFor="letterhead-title"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  Letterhead Title
                </label>
                <input
                  id="letterhead-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Example: Customer Agreement Letter"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                {activeRecordId && (
                  <p className="mt-1 text-xs text-blue-600">
                    Editing an existing saved letterhead. Saving will update this record.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">

                <button
                  type="button"
                  onClick={() => {
                    setShowLetterheadForm(false);
                    setNotice("");
                    setError("");
                  }}
                  title="Home - Saved Letterheads"
                  aria-label="Home - Saved Letterheads"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700 transition hover:bg-blue-100"
                >
                  <Home size={18} />
                  Home
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : activeRecordId
                      ? "Update Letterhead"
                      : "Save Letterhead"}
                </button>
              </div>
            </div>

            {notice && (
              <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
                {notice}
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}
          </div>
            </>
          )}

          {!showLetterheadForm && (
            <>
              {/* SAVED LETTERHEADS */}
          <div className="letterhead-no-print overflow-hidden rounded-2xl border-2 border-black bg-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black bg-gradient-to-r from-blue-700 via-indigo-600 to-purple-600 px-5 py-5">
              <div>
                <h2 className="text-xl font-extrabold text-white">
                  Saved Letterheads
                </h2>
                <p className="mt-1 text-sm font-medium text-blue-100">
                  Open a saved letterhead to continue editing it.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/40 bg-white/20 px-3 py-1 text-xs font-bold text-white">
                  {savedLetterheads.length} saved
                </span>
                <button
                  type="button"
                  onClick={createNewLetterhead}
                  className="rounded-lg bg-white px-4 py-2.5 text-sm font-extrabold text-blue-700 shadow hover:bg-blue-50"
                >
                  + New Letterhead
                </button>
              </div>
            </div>

            {loading ? (
              <div className="p-6 text-center text-sm text-slate-600">
                Loading saved letterheads...
              </div>
            ) : savedLetterheads.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-600">
                No saved letterheads yet. Click New Letterhead to create your first one.
              </div>
            ) : (
              <>
              {/* MOBILE SAVED LETTERHEAD CARDS */}
              <div className="space-y-3 p-3 sm:hidden">
                {savedLetterheads.map((record) => (
                  <div key={record.id} className="rounded-xl border border-slate-300 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => openLetterhead(record)} className="min-w-0 flex-1 break-words text-left font-bold text-blue-700 underline">
                        {record.title}
                      </button>
                      {activeRecordId === record.id && (
                        <span className="shrink-0 rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-700">CURRENT</span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-600">
                      Created: {record.created_at ? new Date(record.created_at).toLocaleString("en-IN") : "—"}
                    </p>
                    <div className="mt-3 flex gap-2 border-t border-slate-200 pt-3">
                      <button type="button" onClick={() => openLetterhead(record)} title="Edit letterhead" aria-label="Edit letterhead" className="rounded-lg border border-blue-300 bg-blue-50 p-2 text-blue-700">
                        <Pencil size={17} />
                      </button>
                      <button type="button" onClick={() => handleDelete(record)} title="Delete letterhead" aria-label="Delete letterhead" className="rounded-lg border border-red-300 bg-red-50 p-2 text-red-700">
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full min-w-[650px] border-collapse text-center text-sm">
                  <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-800">
                    <tr>
                      <th className="border border-black px-5 py-3 text-center font-extrabold">
                        Title
                      </th>
                      <th className="border border-black px-5 py-3 text-center font-extrabold">
                        Created At
                      </th>
                      <th className="border border-black px-5 py-3 text-center font-extrabold">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {savedLetterheads.map((record) => (
                      <tr key={record.id} className="hover:bg-blue-50">
                        <td className="border border-black px-5 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => openLetterhead(record)}
                            className="font-extrabold text-blue-700 underline decoration-blue-300 underline-offset-4 hover:text-blue-900"
                            title="View letterhead"
                          >
                            {record.title}
                          </button>
                          {activeRecordId === record.id && (
                            <span className="ml-2 rounded bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-700">
                              CURRENT
                            </span>
                          )}
                        </td>

                        <td className="border border-black px-5 py-4 text-center font-medium text-slate-700">
                          {record.created_at
                            ? new Date(record.created_at).toLocaleString("en-IN")
                            : "—"}
                        </td>

                        <td className="border border-black px-5 py-4 text-center">
                          <div className="flex items-center justify-center gap-3">
                            <button
                              type="button"
                              onClick={() => openLetterhead(record)}
                              title="Edit letterhead"
                              aria-label="Edit letterhead"
                              className="inline-flex items-center justify-center rounded-lg border border-blue-300 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil size={17} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(record)}
                              title="Delete letterhead"
                              aria-label="Delete letterhead"
                              className="inline-flex items-center justify-center rounded-lg border border-red-300 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
            </>
          )}

          {showLetterheadForm && (
            <>
              {/* EDITOR TOOLBAR */}
          <div className="letterhead-no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
  <div className="flex flex-wrap items-center gap-2">

    <select
      aria-label="Font family"
      title="Font family"
      defaultValue="Arial"
      onMouseDown={captureEditorSelection}
      onChange={(e) => formatDocument("fontName", e.target.value)}
      className="h-10 min-w-[135px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
    >
      <option value="Arial">Arial</option>
      <option value="Calibri">Calibri</option>
      <option value="Cambria">Cambria</option>
      <option value="Georgia">Georgia</option>
      <option value="Times New Roman">Times New Roman</option>
      <option value="Verdana">Verdana</option>
      <option value="Tahoma">Tahoma</option>
    </select>

    <select
      aria-label="Font size"
      title="Font size"
      defaultValue="12"
      onMouseDown={captureEditorSelection}
      onChange={(e) => formatDocument("fontSize", e.target.value)}
      className="h-10 w-[88px] rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700"
    >
      {[
        "8", "9", "10", "11", "12", "14", "16",
        "18", "20", "22", "24", "28", "32", "36", "48", "72"
      ].map((size) => (
        <option key={size} value={size}>{size} pt</option>
      ))}
    </select>

    <div className="mx-1 h-8 w-px bg-slate-200" />

    <button type="button" title="Bold" aria-label="Bold"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("bold")} className={toolbarButton}>
      <Bold size={17} />
    </button>

    <button type="button" title="Italic" aria-label="Italic"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("italic")} className={toolbarButton}>
      <Italic size={17} />
    </button>

    <button type="button" title="Underline" aria-label="Underline"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("underline")} className={toolbarButton}>
      <Underline size={17} />
    </button>

    <button type="button" title="Strikethrough" aria-label="Strikethrough"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("strikeThrough")} className={toolbarButton}>
      <Strikethrough size={17} />
    </button>

    <label title="Font colour"
      className="flex h-10 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700">
      <Baseline size={18} />
      <input type="color" aria-label="Font colour" defaultValue="#000000"
        onMouseDown={captureEditorSelection}
        onChange={(e) => formatDocument("foreColor", e.target.value)}
        className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" />
    </label>

    <label title="Text highlight"
      className="flex h-10 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700">
      <Highlighter size={18} />
      <input type="color" aria-label="Text highlight" defaultValue="#ffff00"
        onMouseDown={captureEditorSelection}
        onChange={(e) => formatDocument("hiliteColor", e.target.value)}
        className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" />
    </label>

    <div className="mx-1 h-8 w-px bg-slate-200" />

    <button type="button" title="Align left" aria-label="Align left"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("justifyLeft")} className={toolbarButton}>
      <AlignLeft size={18} />
    </button>

    <button type="button" title="Center" aria-label="Center"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("justifyCenter")} className={toolbarButton}>
      <AlignCenter size={18} />
    </button>

    <button type="button" title="Align right" aria-label="Align right"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("justifyRight")} className={toolbarButton}>
      <AlignRight size={18} />
    </button>

    <button type="button" title="Justify" aria-label="Justify"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("justifyFull")} className={toolbarButton}>
      <AlignJustify size={18} />
    </button>

    <button type="button" title="Bullet list" aria-label="Bullet list"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("insertUnorderedList")} className={toolbarButton}>
      <List size={18} />
    </button>

    <button type="button" title="Numbered list" aria-label="Numbered list"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("insertOrderedList")} className={toolbarButton}>
      <ListOrdered size={18} />
    </button>

    <button type="button" title="Increase indent" aria-label="Increase indent"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("indent")} className={toolbarButton}>
      <Indent size={18} />
    </button>

    <button type="button" title="Decrease indent" aria-label="Decrease indent"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("outdent")} className={toolbarButton}>
      <Outdent size={18} />
    </button>

    <div className="mx-1 h-8 w-px bg-slate-200" />

    <button type="button" title="Undo" aria-label="Undo"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("undo")} className={toolbarButton}>
      <Undo2 size={18} />
    </button>

    <button type="button" title="Redo" aria-label="Redo"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("redo")} className={toolbarButton}>
      <Redo2 size={18} />
    </button>

    <button type="button" title="Clear formatting" aria-label="Clear formatting"
      onMouseDown={(e) => { e.preventDefault(); captureEditorSelection(); }}
      onClick={() => formatDocument("removeFormat")} className={toolbarButton}>
      <span className="text-xs font-bold">Tx</span>
    </button>

    <div className="flex-1" />

    <button
      type="button"
      onClick={printDocument}
      title="Print Document"
      aria-label="Print Document"
      className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shadow transition hover:bg-blue-700"
    >
      <Printer size={19} />
    </button>
  </div>
</div>
            </>
          )}
        </>
      )}

      {/* A4 PRINTABLE LETTERHEAD */}
      {activeTab === "letterhead" && showLetterheadForm && (
        <div className="overflow-x-auto rounded-2xl bg-slate-200 p-3 sm:p-6">
          <div className="letterhead-print-area mx-auto box-border h-[1123px] w-[794px] max-w-none rounded-sm bg-white shadow-xl">
            {/* EDITABLE DOCUMENT BODY */}
            <div
              ref={editorRef}
              className="letterhead-editor text-[14px] leading-7 text-slate-900"
              contentEditable
              suppressContentEditableWarning
              onMouseUp={captureEditorSelection}
              onKeyUp={captureEditorSelection}
              onBlur={captureEditorSelection}
              data-placeholder="Type or paste your letter here..."
              spellCheck
            />
          </div>
        </div>
      )}
    </div>
  );
}