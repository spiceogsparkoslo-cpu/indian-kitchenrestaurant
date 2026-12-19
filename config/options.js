// Choices a customer makes for main dishes (menu_items.requires_options = 1).
// Served to the frontend via GET /api/info so both sides always match.
module.exports = {
  SPICE: ['Mild', 'Medium', 'Medium Pluss', 'Sterk', 'Sterk +', 'Sterk ++', 'Sterk +++'],
  ALLERGIES: ['Gluten', 'Cashewnøtter', 'Egg', 'Laktose', 'Mandel', 'Sennep', 'Skalldyr', 'Soya'],
  // Allergen codes used on the menu
  ALLERGEN_CODES: { G: 'Gluten/hvete', N: 'Cashewnøtter', E: 'Egg', L: 'Melk/laktose', ML: 'Mandel', SE: 'Sennep', SK: 'Skalldyr', S: 'Soya' },
  PICKUP_TYPES: ['pickup', 'drive_through'],
  ORDER_STATUSES: ['pending_payment', 'received', 'preparing', 'ready', 'completed', 'cancelled'],
  BOOKING_STATUSES: ['confirmed', 'completed', 'no_show', 'cancelled'],
};
