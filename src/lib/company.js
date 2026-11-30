// How to reach the team behind the site. Used by the Contact page, the footer and the terms.
export const CONTACT = {
  email: "contact@genesisvirtue.com",
  phone: "+917706030003",
  phoneText: "+91 77060 30003",
  whatsapp: "917706030003",
  address: { street: "H-65, Sector 63", city: "Noida", region: "Uttar Pradesh", country: "IN" },
  addressText: "H-65, Sector 63, Noida, India",
};

export const whatsappLink = (message = "Hi, I have a question about Lokal Lens.") => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(message)}`;
export const mapLink = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACT.addressText)}`;
