// How to reach the team behind the site. Used by the Contact page, the footer and the terms.
export const CONTACT = {
  email: "contact@genesisvirtue.com",
  phone: "+917706030003",
  phoneText: "+91 77060 30003",
  whatsapp: "917706030003",
  address: { street: "H-65, Sector 63", city: "Noida", region: "Uttar Pradesh", country: "IN" },
  addressText: "H-65, Sector 63, Noida, India",
  // The map pin of the Genesis Virtue listing on the site, so "Open in Maps" lands on the same spot.
  geo: { lat: 28.62708, lng: 77.37656 },
};

export const whatsappLink = (message = "Hi, I have a question about Lokal Lens.") => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(message)}`;
export const mapLink = () => `https://www.google.com/maps/search/?api=1&query=${CONTACT.geo.lat},${CONTACT.geo.lng}`;
