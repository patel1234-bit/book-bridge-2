/* ==========================================
   BookBridgee - Admin Photo & Book Management
========================================== */

let isAdminMode = localStorage.getItem("admin_mode") === "true";

document.addEventListener("DOMContentLoaded", async () => {
    const adminToggleBtn = document.getElementById("adminToggleBtn");
    const adminBadge = document.getElementById("adminBadge");
    const currentUser = JSON.parse(localStorage.getItem("rcti_gtu_current_user") || "null");
    const isRealAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'SUPER_ADMIN');
    if (!isRealAdmin) {
        if (adminToggleBtn) adminToggleBtn.style.display = 'none';
        if (adminBadge) adminBadge.style.display = 'none';
        localStorage.setItem("admin_mode", "false");
        isAdminMode = false;
        return;
    } else {
        if (adminToggleBtn) adminToggleBtn.classList.remove('d-none');
    }
    const editBookForm = document.getElementById("editBookForm");
    const editImageFile = document.getElementById("editImageFile");
    const editImagePreview = document.getElementById("editImagePreview");

    let editedBase64Image = "";

    // Sync Admin UI State on Load
    function syncAdminUI() {
        if (adminBadge) {
            if (isAdminMode) {
                adminBadge.classList.remove("d-none");
            } else {
                adminBadge.classList.add("d-none");
            }
        }
        if (adminToggleBtn) {
            if (isAdminMode) {
                adminToggleBtn.innerHTML = '<i class="bi bi-shield-x me-1"></i> Exit Admin Mode';
                adminToggleBtn.className = 'btn btn-danger btn-sm';
            } else {
                adminToggleBtn.innerHTML = '<i class="bi bi-shield-lock me-1"></i> Admin Access';
                adminToggleBtn.className = 'btn btn-outline-danger btn-sm';
            }
        }
    }

    // Toggle Admin Mode
    if (adminToggleBtn) {
        adminToggleBtn.addEventListener("click", () => {
            if (!isAdminMode) {
        if (!isRealAdmin) {
            alert("❌ Unauthorized: Only verified administrators can access Admin Mode.");
            return;
        }
        isAdminMode = true;
        localStorage.setItem("admin_mode", "true");
        alert("🔓 Admin Edit Mode Activated.");
    } else {
                isAdminMode = false;
                localStorage.setItem("admin_mode", "false");
                alert("🔒 Admin Mode Exited.");
            }

            syncAdminUI();
            if (typeof applyFilters === "function") {
                applyFilters();
            } else if (typeof renderBooks === "function") {
                renderBooks(books);
            }
        });
    }

    // Listen for Edit / Replace Photo & Delete Button Clicks on Books Container
    const booksContainer = document.getElementById("booksContainer");
    if (booksContainer) {
        booksContainer.addEventListener("click", async (e) => {
            // Admin Delete Button Clicked
            const delBtn = e.target.closest(".admin-delete-btn");
            if (delBtn) {
                const rawId = delBtn.getAttribute("data-id");
                const bookIndex = books.findIndex(b => String(b.id) === String(rawId));
                if (bookIndex === -1) return;

                if (confirm(`Are you sure you want to delete "${books[bookIndex].title}" from the catalog?`)) {
                    try {
                        if (window.BookAPI && typeof window.BookAPI.deleteBook === "function") {
                            await window.BookAPI.deleteBook(rawId);
                        }
                        books.splice(bookIndex, 1);
                        if (typeof applyFilters === "function") applyFilters();
                        alert("🗑️ Book removed successfully by Admin.");
                    } catch (err) {
                        alert(err.message || "Could not delete book.");
                    }
                }
                return;
            }

            // Admin Edit Button Clicked
            const editBtn = e.target.closest(".admin-edit-btn");
            if (editBtn) {
                const rawId = editBtn.getAttribute("data-id");
                const book = books.find(b => String(b.id) === String(rawId));
                if (!book) return;

                document.getElementById("editBookId").value = book.id;
                document.getElementById("editTitle").value = book.title || "";
                document.getElementById("editAuthor").value = book.author || "";
                document.getElementById("editDepartment").value = book.department || book.branch || "";
                document.getElementById("editSemester").value = book.semester || 1;
                document.getElementById("editCategory").value = book.category || book.genre || "";
                document.getElementById("editType").value = book.type || (book.mode === "donate" ? "Donate" : "Sell");
                document.getElementById("editCondition").value = book.condition || "Good";
                document.getElementById("editPrice").value = book.price || 0;

                editedBase64Image = ""; // Reset file selection
                if (editImagePreview) {
                    const fallback = window.DEFAULT_BOOK_COVER || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 420' width='300' height='420'%3E%3Crect width='300' height='420' rx='12' fill='%231e3a8a'/%3E%3Ctext x='150' y='210' font-size='48' fill='%23fff' text-anchor='middle'%3E📚%3C/text%3E%3C/svg%3E";
                    editImagePreview.src = book.image || book.cover || fallback;
                    editImagePreview.onerror = function() { this.onerror = null; this.src = fallback; };
                }

                const editModalEl = document.getElementById("editBookModal");
                if (editModalEl && typeof bootstrap !== "undefined") {
                    const modal = bootstrap.Modal.getOrCreateInstance(editModalEl);
                    modal.show();
                }
            }
        });
    }

    let editedFileObj = null;

    // New Image Selection Preview for Admin Edit Modal
    if (editImageFile) {
        editImageFile.addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (!file) return;
            editedFileObj = file;

            const reader = new FileReader();
            reader.onload = function (event) {
                editedBase64Image = event.target.result;
                if (editImagePreview) editImagePreview.src = editedBase64Image;
            };
            reader.readAsDataURL(file);
        });
    }

    // Submit Admin Edit Form
    if (editBookForm) {
        editBookForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            const bookId = String(document.getElementById("editBookId").value);
            const book = books.find(b => String(b.id) === bookId);
            if (!book) return;

            const updatedTitle = document.getElementById("editTitle").value.trim();
            const updatedAuthor = document.getElementById("editAuthor").value.trim();
            const updatedDept = document.getElementById("editDepartment").value;
            const updatedSem = Number(document.getElementById("editSemester").value);
            const updatedCat = document.getElementById("editCategory").value;
            const updatedType = document.getElementById("editType").value;
            const updatedCondition = document.getElementById("editCondition").value;
            const updatedPrice = Number(document.getElementById("editPrice").value);

            try {
                if (window.BookAPI && typeof window.BookAPI.updateBook === "function") {
                    await window.BookAPI.updateBook(bookId, {
                        title: updatedTitle,
                        author: updatedAuthor,
                        branch: updatedDept,
                        semester: updatedSem,
                        genre: updatedCat,
                        mode: updatedType === "Donate" ? "donate" : (updatedType === "Exchange" ? "exchange" : "sell"),
                        condition: updatedCondition,
                        price: updatedPrice,
                        cover_image: editedFileObj || undefined
                    });
                }
                book.title = updatedTitle;
                book.author = updatedAuthor;
                book.department = updatedDept;
                book.semester = updatedSem;
                book.category = updatedCat;
                book.type = updatedType;
                book.condition = updatedCondition;
                book.price = updatedPrice;
                if (editedBase64Image) book.image = editedBase64Image;

                if (typeof applyFilters === "function") applyFilters();
                else if (typeof renderBooks === "function") renderBooks(books);

                const editModalEl = document.getElementById("editBookModal");
                if (editModalEl && typeof bootstrap !== "undefined") {
                    const modal = bootstrap.Modal.getInstance(editModalEl);
                    if (modal) modal.hide();
                }

                alert(`✅ Success! "${book.title}" details updated by Admin.`);
            } catch (err) {
                alert(err.message || "Could not save book updates.");
            }
        });
    }

    // Helper to persist edits in localStorage
    function persistCatalogChanges() {
        try {
            localStorage.setItem("admin_edited_catalog", JSON.stringify(books));
        } catch (err) {
            console.error("Failed to save catalog updates:", err);
        }
    }

    syncAdminUI();
});
