import { storeAccount } from "../state/children.js";
import { applyAppearance } from "../state/theme.js";
import { fetchRole, fetchStudents } from "../data/repository.js";
import { beginLogin } from "../auth/oauth.js";
import { isOAuthConfigured } from "../auth/oauth-config.js";
import { rainbowMark } from "../components/rainbow-mark.js";

/** After login: find the account's students and role, and pick a student. */
export async function establishSession() {
  const [students, role] = await Promise.all([fetchStudents(), fetchRole()]);
  if (students.length === 0) throw new Error("Zu diesem Konto wurde kein Schüler-Zugang gefunden.");
  storeAccount(students, role);
  // Settings are stored per student, so they are only known from here on.
  applyAppearance();
}

export function renderLogin(container, { error: initialError = "" } = {}) {
  container.innerHTML = `
    <div class="login-view">
      ${rainbowMark("login-mark")}
      <div>
        <div class="view-title login-title">Anmelden</div>
        <div class="view-subtitle">Mit deinem beste.schule-Konto</div>
      </div>
      ${
        isOAuthConfigured()
          ? `<div class="section">
               <button type="button" id="oauth-login" class="button-primary">Mit beste.schule anmelden</button>
               <label class="login-checkbox">
                 <input id="remember" type="checkbox" />
                 Angemeldet bleiben
               </label>
             </div>`
          : `<div class="login-error" role="alert">
               Diese Installation hat keine OAuth-Client-ID hinterlegt, deshalb
               ist keine Anmeldung möglich. Siehe js/auth/oauth-config.js.
             </div>`
      }
      <div id="login-error" class="login-error" role="alert" hidden></div>
      <div class="login-help">
        Die Anmeldung läuft direkt über beste.schule — bessere.schule bekommt
        dein Passwort nie zu sehen. bessere.schule ist eine inoffizielle App
        und nicht mit beste.schule verbunden.
        <br><a class="legal-link" href="#/mehr/rechtliches">Impressum &amp; Datenschutz</a>
      </div>
    </div>
  `;

  const errorBox = container.querySelector("#login-error");

  if (initialError) {
    errorBox.textContent = initialError;
    errorBox.hidden = false;
  }

  container.querySelector("#oauth-login")?.addEventListener("click", () => {
    beginLogin({ remember: container.querySelector("#remember").checked }).catch((err) => {
      errorBox.textContent = err.message || "Anmeldung fehlgeschlagen.";
      errorBox.hidden = false;
    });
  });
}
