/* ==========================================
   BookBridgee - Upload & Exchange Offer Logic
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    const uploadForm = document.getElementById("uploadBookForm");
    const mrpInput = document.getElementById("uploadOriginalPrice");
    const conditionSelect = document.getElementById("uploadCondition");
    const typeSelect = document.getElementById("uploadType");
    const calculatedPriceEl = document.getElementById("calculatedPrice");
    const finalPriceInput = document.getElementById("finalPrice");
    const priceCalcExplain = document.getElementById("priceCalcExplain");
    const imageFileInput = document.getElementById("uploadImageFile");
    const imagePreviewContainer = document.getElementById("imagePreviewContainer");
    const imagePreview = document.getElementById("imagePreview");
    const mrpContainer = document.getElementById("mrpContainer");
    const priceCalculatorBox = document.getElementById("priceCalculatorBox");

    let uploadedBase64Image = "";
    let uploadedFileObj = null;

    // Condition Multipliers for Exchange Offer Price Calculation
    const conditionMultipliers = {
        "Like New": { rate: 0.80, label: "80% of MRP" },
        "Excellent": { rate: 0.65, label: "65% of MRP" },
        "Good": { rate: 0.50, label: "50% of MRP" },
        "Fair": { rate: 0.35, label: "35% of MRP" }
    };

    // Calculate Exchange Price Automatically based on Condition & Original MRP
    function updateExchangePrice() {
        if (!typeSelect) return;
        const offerType = typeSelect.value;
        if (offerType === "Donate" || offerType === "Exchange") {
            if (mrpContainer) mrpContainer.style.display = "none";
            if (priceCalculatorBox) priceCalculatorBox.style.display = "none";
            if (calculatedPriceEl) calculatedPriceEl.textContent = offerType === "Donate" ? "Free (Donate)" : "Free (Book Swap)";
            if (finalPriceInput) finalPriceInput.value = 0;
            return;
        } else {
            if (mrpContainer) mrpContainer.style.display = "block";
            if (priceCalculatorBox) priceCalculatorBox.style.display = "block";
        }

        const mrp = Number(mrpInput ? mrpInput.value : 0) || 0;
        const condition = conditionSelect ? conditionSelect.value : "Good";
        const info = conditionMultipliers[condition] || conditionMultipliers["Good"];

        const estPrice = Math.round(mrp * info.rate);
        if (calculatedPriceEl) calculatedPriceEl.textContent = `₹${estPrice}`;
        if (finalPriceInput) finalPriceInput.value = estPrice;
        if (priceCalcExplain) priceCalcExplain.textContent = `Based on condition "${condition}" (${info.label})`;
    }

    if (mrpInput) mrpInput.addEventListener("input", updateExchangePrice);
    if (conditionSelect) conditionSelect.addEventListener("change", updateExchangePrice);
    if (typeSelect) typeSelect.addEventListener("change", updateExchangePrice);

    // Image File Selection & Preview
    if (imageFileInput) {
        imageFileInput.addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (!file) return;
            uploadedFileObj = file;

            const reader = new FileReader();
            reader.onload = function (event) {
                uploadedBase64Image = event.target.result;
                if (imagePreview) imagePreview.src = uploadedBase64Image;
                if (imagePreviewContainer) imagePreviewContainer.classList.remove("d-none");
            };
            reader.readAsDataURL(file);
        });
    }

    // Handle Form Submission (Add New Book to Catalog via Backend API)
    if (uploadForm) {
        uploadForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            const currentUser = await window.BookAPI?.getCurrentUser?.();
            if (!currentUser) {
                alert("Please login with your student account before listing a book.");
                window.location.href = "login.html?redirect=browse.html";
                return;
            }

            const title = document.getElementById("uploadTitle").value.trim();
            const author = document.getElementById("uploadAuthor").value.trim();
            const department = document.getElementById("uploadDepartment").value;
            const semester = Number(document.getElementById("uploadSemester").value);
            const category = document.getElementById("uploadCategory").value;
            const offerType = typeSelect.value;
            const condition = conditionSelect.value;
            const price = (offerType === "Donate" || offerType === "Exchange") ? 0 : Number(finalPriceInput.value);

            if (!title || !author || price < 0 || (offerType === "Sell" && price <= 0)) {
                alert("Please enter valid book title, author, and positive price.");
                return;
            }

            const modeVal = offerType === "Donate" ? "donate" : (offerType === "Exchange" ? "exchange" : "sell");
            let savedBook = null;
            if (window.BookAPI && typeof window.BookAPI.addBook === "function") {
                const apiPayload = {
                    title: title,
                    author: author,
                    branch: department,
                    semester: semester,
                    gtu_code: "",
                    condition: condition,
                    price: price,
                    original_price: Number(mrpInput ? mrpInput.value : 0) || null,
                    mode: modeVal,
                    resource_type: category || "Textbook",
                    genre: department,
                    subject: title,
                    cover_image: uploadedFileObj || undefined
                };
                try {
                    savedBook = await window.BookAPI.addBook(apiPayload);
                } catch (apiErr) {
                    alert(apiErr.message || "Failed to publish book. Please check your details and try again.");
                    return;
                }
            }

            const resolvedBook = typeof normalizeApiBook === "function" && savedBook
                ? normalizeApiBook(savedBook)
                : {
                    id: savedBook?.id || Date.now(),
                    title,
                    author,
                    department,
                    branch: department,
                    semester,
                    category,
                    condition,
                    price,
                    type: offerType,
                    mode: modeVal,
                    image: savedBook?.cover || uploadedBase64Image || window.DEFAULT_BOOK_COVER,
                    cover: savedBook?.cover || uploadedBase64Image || window.DEFAULT_BOOK_COVER
                };

            books.unshift(resolvedBook);

            if (typeof window.updateLiveStatsUI === "function") {
                window.updateLiveStatsUI();
            }

            // Re-render books grid
            if (typeof applyFilters === "function") {
                applyFilters();
            } else if (typeof renderBooks === "function") {
                renderBooks(books);
            }

            // Close Modal & Reset Form
            const modalEl = document.getElementById("uploadBookModal");
            if (modalEl && typeof bootstrap !== "undefined") {
                const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
                modal.hide();
            }

            uploadForm.reset();
            if (imagePreviewContainer) imagePreviewContainer.classList.add("d-none");
            uploadedBase64Image = "";
            updateExchangePrice();

            // Scroll to books section
            const booksSec = document.getElementById("books-section");
            if (booksSec) booksSec.scrollIntoView({ behavior: "smooth" });

            // Success Notification
            alert(`🎉 Success! "${title}" has been added to the BookBridgee catalog with an Exchange Offer price of ₹${price}.`);
        });
    }

    // Initialize initial calculation
    updateExchangePrice();
});
