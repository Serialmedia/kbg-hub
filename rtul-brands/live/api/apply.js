// An application to be on Pitch Your Brand, from the form at /pitch-your-brand.
module.exports = require('./_inbox.js')(({ text, link }) => ({
  name: text('name', 120, true),
  email: text('email', 200, true),
  brand: text('brand', 160, true),
  category: text('category', 80, true),
  website: link('website', 300),
  instagram: text('instagram', 120),
  founded: text('founded', 4),
  stage: text('stage', 80),
  revenue: text('revenue', 80),
  capital: text('capital', 80),
  about: text('about', 4000, true),
  pitch: text('pitch', 4000, true),
  use: text('use', 4000),
}));
