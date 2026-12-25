/** Every number in the text, so "$1,450.00" and "1450" are the same amount. */
const numbersIn = (source) => new Set((String(source).match(/\d[\d,]*(?:\.\d+)?|\.\d+/g) || []).map((n) => Number(n.replace(/,/g, ''))));

module.exports = { numbersIn };
