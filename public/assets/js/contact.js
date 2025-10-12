import './site.js';

const form = document.querySelector('#contact-form');
const feedback = document.querySelector('#contact-feedback');

if (form) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!feedback) return;
    feedback.className = '';
    feedback.textContent = '';

    const formData = new FormData(form);
    const fullName = formData.get('fullName');
    const email = formData.get('email');

    if (!fullName || !email) {
      feedback.className = 'alert danger';
      feedback.textContent = 'Merci de renseigner au minimum votre nom et votre email.';
      return;
    }

    feedback.className = 'alert success';
    feedback.innerHTML =
      "Merci ! Votre message a bien été enregistré. Notre équipe vous recontactera sous 24h ouvrées à l'adresse <strong>" +
      String(email) +
      '</strong>.';
    form.reset();
  });
}
