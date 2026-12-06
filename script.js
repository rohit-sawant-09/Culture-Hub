async function checkLoginStatus() {
    const authNav = document.getElementById("auth-nav");
    if (!authNav) {
        return;
    }

    try {
        const response = await fetch("/api/me");
        const data = await response.json();

        if (data.loggedIn && data.user) {
            authNav.innerHTML =
                '<li class="nav-item"><span class="nav-link user-greeting">Hello, ' +
                escapeHtml(data.user.full_name) +
                '</span></li>' +
                '<li class="nav-item"><button type="button" class="nav-link btn-logout" onclick="logoutUser()">Logout</button></li>';
        }
    } catch (error) {
        console.error(error);
    }
}

async function logoutUser() {
    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });
        if (response.ok) {
            window.location.href = "index.html";
        }
    } catch (error) {
        console.error(error);
    }
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function setupCountrySearch() {
    const searchForm = document.getElementById("search-form");
    const searchInput = document.getElementById("search-input");
    const searchMessage = document.getElementById("search-message");
    const countryCols = document.querySelectorAll(".country-col");

    if (!searchForm || !searchInput) {
        return;
    }

    searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const query = searchInput.value.trim().toLowerCase();
        let matchCount = 0;

        for (let i = 0; i < countryCols.length; i++) {
            const countryName = countryCols[i].getAttribute("data-country").toLowerCase();
            if (query === "" || countryName.includes(query)) {
                countryCols[i].style.display = "";
                matchCount++;
            } else {
                countryCols[i].style.display = "none";
            }
        }

        if (matchCount === 0) {
            searchMessage.textContent = 'No culture found matching "' + searchInput.value.trim() + '". Try India, Japan, Egypt, or Mexico.';
            searchMessage.style.display = "block";
        } else {
            searchMessage.textContent = "";
            searchMessage.style.display = "none";
        }

        const culturesSection = document.getElementById("cultures");
        if (culturesSection) {
            culturesSection.scrollIntoView();
        }
    });
}

function setupContactForm() {
    const contactForm = document.getElementById("contact-form");
    const contactStatus = document.getElementById("contact-status");

    if (!contactForm) {
        return;
    }

    contactForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = document.getElementById("contact-name").value.trim();
        const email = document.getElementById("contact-email").value.trim();
        const subject = document.getElementById("contact-subject").value.trim();
        const message = document.getElementById("contact-message").value.trim();

        if (!name || !email || !subject || !message) {
            contactStatus.textContent = "Please fill in all fields.";
            contactStatus.className = "form-message error-message";
            return;
        }

        if (!email.includes("@") || !email.includes(".")) {
            contactStatus.textContent = "Please enter a valid email address.";
            contactStatus.className = "form-message error-message";
            return;
        }

        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ name: name, email: email, subject: subject, message: message })
            });

            let data = {};
            try {
                data = await response.json();
            } catch (parseError) {
                contactStatus.textContent = "Server returned an invalid response. Make sure you opened http://localhost:3000.";
                contactStatus.className = "form-message error-message";
                return;
            }

            if (response.ok) {
                contactStatus.textContent = data.message;
                contactStatus.className = "form-message success-message";
                contactForm.reset();
            } else {
                contactStatus.textContent = data.message || "Could not send message.";
                contactStatus.className = "form-message error-message";
            }
        } catch (error) {
            contactStatus.textContent = "Cannot connect to the Node.js server. Make sure 'npm start' is running.";
            contactStatus.className = "form-message error-message";
        }
    });
}

document.addEventListener("DOMContentLoaded", function () {
    checkLoginStatus();
    setupCountrySearch();
    setupContactForm();
});
