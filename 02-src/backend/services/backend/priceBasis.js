// Says where every dollar figure in a report comes from. A price the customer
// gave us is left as it is. The AI wrote every other one from general knowledge,
// so it is marked "est." and the cost section explains the mark.
const { headingOf } = require('./reportSections');

const NOTE = '- “est.” marks our AI’s estimate from general knowledge. It is not a looked-up or local price. Prices without it come from your quote or the details you gave us.';

// Not "$06", which is a scan tool screen.
const NUMBER = String.raw`(?!0\d)\d+(?:,\d{3})*(?:\.\d+)?`;
// "$90", "$65–95", "$700 to $1,600", "$130–175/hr", "$400+"
const PRICE = new RegExp(String.raw`\$\s?${NUMBER}(?:\s?(?:-|–|—|to)\s?\$\s?${NUMBER}|\s?[-–—]\s?${NUMBER}(?![\d%]))?\+?(?:\s?\/\s?(?:hr|hour)\b|\s(?:per|an)\shour\b)?( est\.)?(\.(?=[\s*"”)]|$))?`, 'gi');
const amounts = (text) => (text.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => Number(n.replace(/,/g, '')));

/** Prices the customer gave us. A bare number such as "F-150" is not a price. */
function givenPrices(customer, payload = {}) {
  const printed = String(customer).match(/\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\.\d{2}\b/g) || [];
  const lines = payload.quoteLines?.lines?.map((line) => Math.abs(line.amount)) || [];
  return new Set([...printed.flatMap(amounts), ...amounts(String(payload.shopQuoteAmount ?? '')), ...lines, payload.quoteLines?.total]);
}

function withPriceBasis(text, given) {
  let last = 0;
  return text.split('\n').flatMap((line) => {
    const heading = headingOf(line, last);
    if (heading) last = heading.section.number;
    const marked = line.replace(PRICE, (price, done, stop) => {
      if (done || amounts(price).every((n) => n === 0 || given.has(n))) return price;
      return `${stop ? price.slice(0, -1) : price} est.`;
    });
    return heading?.section.key === 'costBreakdown' ? [marked, NOTE] : [marked];
  }).join('\n');
}

/** Dollars an hour, or null when it is not a believable shop rate. */
function laborRate(value) {
  const rate = Number(String(value ?? '').replace(/[$,\s]/g, ''));
  return rate >= 10 && rate <= 1000 ? Math.round(rate * 100) / 100 : null;
}

module.exports = { withPriceBasis, givenPrices, laborRate, NOTE };
