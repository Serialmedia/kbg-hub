// A partnership application from the homepage. It lands in the same spreadsheet as the show's applications,
// marked "RTUL partnership" in the Category column. What that sheet has no column of its own for goes with the pitch.
module.exports = require('./_inbox.js')(({ text, link, list }) => {
  const site = link('link', 300, true);          // a web address, or an Instagram handle starting with @
  const handle = site.startsWith('@');
  const category = text('category', 40, true);
  const revenue = text('revenue', 40, true);
  const share = text('membershipShare', 40, true);
  const wants = list('lookingFor');
  return {
    name: text('founderName', 120, true),
    email: text('email', 200, true),
    brand: text('brandName', 160, true),
    category: `RTUL partnership: ${category}`,
    website: handle ? '' : site,
    instagram: handle ? site : '',
    stage: text('stage', 80, true),
    revenue: /^pre-revenue$/i.test(revenue) ? revenue : `${revenue} a month`,
    about: text('description', 4000, true),
    pitch: `Looking for: ${wants.join(', ') || 'not said'}. ` +
      `Memberships or subscriptions: ${/^none yet$/i.test(share) ? 'none yet' : `${share} of monthly revenue`}.`,
  };
});
