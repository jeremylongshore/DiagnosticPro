/**
 * Free safety warnings and the first test to ask for, from what the customer
 * typed. Fixed rules, no AI, and worked out in the browser: a warning must
 * never wait for a server, a limit or a payment. Each warning says "if", so a
 * rule that matches too widely still tells the truth.
 */
export interface Reported {
  equipmentType: string;
  problemDescription: string;
  symptoms: string[];
  errorCodes: string;
  shopRecommendation: string;
}

const HOME = ["hvac"];
const DEVICES = ["power-tools", "electronics"];
const GENERATOR = ["generator"];
const DIESEL = ["diesel-trucks", "semi-trucks"];
export const ROAD = ["automotive", "gas-trucks", "diesel-trucks", "semi-trucks", "motorcycles", "rvs"];
const FUEL_GAS = /\b(?:gas|gasoline|petrol|propane|fuel|diesel)\b/;

interface Rule {
  match: RegExp;
  /** Also needed, when one word alone is too common. */
  and?: RegExp;
  only?: string[];
  not?: string[];
  say: string;
}

const SAFETY: Rule[] = [
  { match: /\S/, only: GENERATOR,
    say: "If it runs, its exhaust can kill. Keep it outside, more than 20 feet from doors and windows, and never in a garage." },
  { match: /\S/, only: GENERATOR,
    say: "If it is a standby generator, it can start by itself at any time. Turning off the house power makes it start, so keep your hands out of it." },
  { match: /carbon monoxide|\bco (?:alarm|detector)|exhaust (?:smell|fumes?|gas)[^.]*(?:cab|inside|interior)|(?:headache|dizzy)/,
    say: "If a carbon monoxide alarm sounds, or you smell exhaust inside or feel dizzy, get everyone into fresh air first, then call for help." },
  { match: /\b(?:smell|smells|odou?r|leak|leaks|leaking|hiss\w*|fumes)\b|propane system/, and: /\b(?:gas|propane)\b/, only: [...HOME, ...GENERATOR, "rvs"],
    say: "If you smell gas or propane, don’t touch switches or light anything. Leave, then call the gas company or the fire department from outside." },
  { match: /\b(?:smell|smells|odou?r|leak|leaks|leaking|drip\w*|fumes)\b/, and: FUEL_GAS, only: ["marine"],
    say: "If you smell gasoline on the boat, don’t start the engine or switch anything on. Fumes collect in the bilge and can explode." },
  { match: /\b(?:smell|smells|odou?r|leak|leaks|leaking|drip\w*|puddle|fumes)\b/, and: FUEL_GAS, not: [...HOME, ...DEVICES, ...GENERATOR, "marine"],
    say: "If fuel is leaking or you smell it strongly, don’t start the engine. Keep flames and sparks away and have it towed." },
  { match: /\bbreakers?\b|\bfuses?\b/, only: HOME,
    say: "If a breaker trips, leave the unit off. Don’t reset it until a technician has ruled out an electrical fault." },
  { match: /burning|\bsmok(?:e|es|ing)\b|\bon fire\b|\bflames?\b|\bmelt\w*|\bspark(?:s|ing)\b/, not: DEVICES,
    say: "If you see smoke or smell burning, switch it off and move away from it. Don’t run it again until the cause is found." },
  { match: /burning|\bsmok(?:e|es|ing)\b|\bmelt\w*|\bspark(?:s|ing)\b|swollen|swelling|bulg\w*|battery[^.]*\bhot\b/, only: [...DEVICES, "golf-carts"],
    say: "If the battery swells, smokes or gets too hot to hold, stop using and charging it. Keep it away from anything that can burn." },
  { match: /\bbrak(?:e|es|ing)\b/, not: [...HOME, ...DEVICES],
    say: "If the brake pedal or lever feels soft, sinks or takes longer to stop you, don’t drive it. Have it towed." },
  { match: /\bsteer(?:s|ing)?\b/, and: /loose|wander|lock|stiff|hard to|heavy|lost|los(?:e|ing)|bind|play|clunk|steering (?:problems|issues)|pull/, not: [...HOME, ...DEVICES],
    say: "If the steering feels loose, sticks or suddenly gets heavy, don’t drive it. Have it towed." },
  // Same rule as the paid report: engine makers pair this level with a stop-engine lamp.
  { match: /\bfmi\s*[:#]?\s*0?[01]\b/, not: [...HOME, ...DEVICES],
    say: "FMI 0 or 1 is the most severe level of that reading. Stop working the machine until it has been checked. If a red stop-engine light is on, stop as soon as it’s safe." },
  { match: /\boil (?:pressure|light|lamp)|low oil pressure/, not: [...HOME, ...DEVICES],
    say: "If the oil pressure light comes on, stop as soon as it’s safe and shut the engine off. Running on can destroy it." },
  { match: /overheat\w*|temperature (?:gauge|light|warning)|running hot|\bsteam\b|boil\w* over/, not: [...HOME, ...DEVICES],
    say: "If it overheats, stop as soon as it’s safe and shut it off. Never open a hot radiator cap." },
  { match: /\bstall(?:s|ed|ing)?\b|(?:dies|died|dying|shuts? (?:off|down)|cuts? (?:out|off)|quits?|los\w+ (?:all )?power) (?:while|when|at|on)/, only: ROAD,
    say: "If it can stall or lose power while moving, stay off fast roads until the cause is found." },
  { match: /wheel bearing|ball joint|tie rod|lug nut|loose wheel|wheel (?:is |feels )?(?:loose|wobbl\w*)|death wobble|tire (?:bulge|bubble)/, not: [...HOME, ...DEVICES],
    say: "If a wheel or steering joint may be loose, don’t drive it. A wheel can lock or come off." },
  { match: /flashing[^.]*(?:engine|light)|(?:engine|light)[^.]*(?:flash|blink)\w*|misfir\w*|\bp03(?:0\d|1[0-2])\b/, only: ROAD,
    say: "If the check engine light flashes, ease off and stop driving soon. It can overheat the catalytic converter." },
  { match: /\bair ?bag\b|\bsrs\b/, only: ROAD,
    say: "If the airbag light stays on, the airbags may not work in a crash. Have it checked before you rely on them." },
];

/** What to ask for before paying. The shop's own recommendation is looked at first. */
const TESTS: Rule[] = [
  { match: /\bp(?:2002|2003|244[a-f]|2459|246[23]|242f|24a4)\b|\bdpf\b|particulate filter|regen/,
    say: "Ask for the filter’s soot and ash readings, a check of its pressure sensor and tubes, and what made it plug up. A new filter plugs again if the cause stays." },
  { match: /\bp(?:20ee|204f|207f|220\w|229\w|20e8)\b|\bdef\b|\bscr\b|\bnox\b|aftertreatment/, only: [...DIESEL, "farm-ag", "compact-equipment", "rvs", "automotive"],
    say: "Ask for a DEF quality test and both NOx sensor readings before anyone replaces the catalyst or doser." },
  { match: /\bp0(?:300|30[1-9]|31[0-2])\b|misfir/, only: DIESEL,
    say: "Ask for a cylinder contribution test and a compression test, so the weak cylinder is measured and not guessed." },
  { match: /\bp0(?:300|30[1-9]|31[0-2])\b|misfir/,
    say: "Ask them to move the coil and plug to another cylinder. If the misfire follows, you’ve found the part. If it stays, test compression and the injector." },
  { match: /\bp0(?:420|430)\b|catalytic|\bcat converter\b/,
    say: "Ask for an exhaust leak check and the oxygen sensor readings before and after the converter. Any misfire has to be fixed first." },
  { match: /\bp0(?:171|174)\b|running lean|vacuum leak/,
    say: "Ask for the fuel trim readings and a smoke test for air leaks before you pay for a sensor." },
  { match: /\bp04(?:4\d|5\d)\b|\bevap\b/, say: "Ask for a smoke test that shows where the vapor leaks before any part is replaced." },
  { match: /\bp0128\b|thermostat (?:stuck|bad|replac\w*)/, not: HOME, say: "Ask for the coolant level and a graph of engine temperature during warm-up. It shows whether the thermostat opens too early." },
  { match: /\bu[01]\d{3}\b/, say: "Ask them to measure power and ground at the module that dropped out, and check its network wiring, before replacing any computer." },
  // Expensive repairs shops recommend
  { match: /head ?gasket/, say: "Ask for a combustion gas test of the coolant and a cooling system pressure test. Either one can show a leaking head gasket." },
  { match: /power ?head|(?:new|rebuil\w*|replac\w*|used|bad|blown) (?:engine|motor)|(?:engine|motor) (?:rebuild|replacement|swap)/, not: [...HOME, ...DEVICES],
    say: "Ask for the compression and leak-down numbers for every cylinder, in writing, before you approve it." },
  { match: /\bp07(?:1[5-9]|2[0-4])\b/, say: "Ask them to test the speed sensor and its wiring before anyone opens or replaces the transmission. The code points at that signal." },
  { match: /transmission|\bp07\d\d\b|\bgear ?box\b|slipping|won[’']?t shift/, not: [...HOME, ...DEVICES],
    say: "Ask for the fluid level and condition, every code stored in the transmission computer, and a pressure or electrical test before a rebuild." },
  { match: /\bturbo/, say: "Ask for a boost leak test and a check of the turbo’s oil supply before replacing it." },
  { match: /injector/, say: "Ask for the balance or return-flow reading of each injector, so only the bad ones are replaced." },
  { match: /alternator|not charging|charging system|\bp0562\b/, not: DEVICES, say: "Ask for the battery test and the charging voltage under load, measured at the battery and at the alternator." },
  { match: /steering rack|power steering/, say: "Ask them to show you where it leaks or binds, and check the fluid and the pump or motor, before replacing the rack." },
  // Home heating and cooling
  { match: /refrigerant|recharge|freon|\bice\b|frozen|freez/, only: HOME, say: "Ask for the airflow check, and for the pressures with superheat and subcooling. If refrigerant is low, ask where the leak is before paying for more." },
  { match: /compressor|condenser|not cooling|capacitor|breaker/, only: HOME, say: "Ask for the capacitor’s measured value next to its rating. Before a new compressor, also ask for its winding and ground tests, done with the power off." },
  { match: /not heating|no heat|furnace|heat exchanger|igniter|ignitor/, only: HOME, say: "Ask for the flame sensor reading and the step where the start-up stops. For a cracked heat exchanger, ask to see the crack." },
  { match: /airflow|short cycling|energy bills/, only: HOME, say: "Ask for the filter, the coil and the duct pressure to be checked first. Poor airflow can look like a failed part." },
  { match: /leak/, only: HOME, say: "Ask them to check the drain line, trap and pan first. A blocked drain is a common reason for water at the indoor unit." },
  // Generators
  { match: /stall|shuts? (?:off|down)|under load|surg|rough/, only: GENERATOR, say: "Ask for the fuel or gas pressure while it runs under load, and the first fault the controller stored." },
  { match: /no power|no output|won[’']?t make power/, only: GENERATOR, say: "Ask for the voltage at the generator’s own output before anyone replaces a circuit board or the transfer switch." },
  { match: /overheat|running hot/, only: GENERATOR, say: "Ask them to check the airflow through the cabinet and the measured engine temperature before replacing a sensor." },
  // Symptoms
  { match: /air brake/, say: "Ask for an air leak-down test with the pressure drop in psi per minute, brakes released and applied." },
  { match: /\bbrak(?:e|es|ing)\b|rotor|caliper/, not: [...HOME, ...DEVICES], say: "Ask for the pad and rotor thickness in numbers, next to the maker’s limits, for each wheel." },
  { match: /overheat|running hot|coolant leak|water pump|radiator/, only: ["marine"], say: "Ask them to check the water intake screens and water pump before anything bigger." },
  { match: /overheat|running hot|coolant leak|water pump|radiator/, not: [...HOME, ...DEVICES, "lawn-garden"], say: "Ask for a cooling system pressure test and a check that the fan runs. They separate a leak from poor flow." },
  { match: /parasitic|(?:battery|batteries)[^.]*(?:dead|dies|drain\w*|flat)|(?:drain\w*|dead) (?:the )?batter/, not: DEVICES, say: "Ask for a battery load test, then the current draw in amps with everything off. That finds what drains it." },
  { match: /won[’']?t (?:start|turn over|crank)|no[- ]start|\bstarter\b|\bclick(?:s|ing)?\b|cranks?/, not: [...HOME, ...DEVICES], say: "Ask for a battery load test and a cable voltage drop test. If it cranks but won’t start, ask for spark and fuel pressure next." },
  { match: /hydraulic/, say: "Ask for the fluid level and the pressure reading at the pump. That tells a weak pump from a leaking cylinder or stuck valve." },
  { match: /\ba\/?c\b|air condition\w*|not cooling|blows? (?:warm|hot)/, not: [...HOME, ...DEVICES], say: "Ask for the high and low side pressures, and where the leak is, before you pay for a recharge or a compressor." },
  { match: /suspension|strut|shocks?\b|ball joint|control arm|tie rod/, not: [...HOME, ...DEVICES], say: "Ask them to show you the play or the leak with the wheel off the ground." },
  { match: /vibrat|shak(?:e|es|ing)|wobbl/, not: [...HOME, ...DEVICES], say: "Ask a technician to feel the vibration with you and note the speed. Then ask for the balance and runout readings." },
  { match: /leak/, not: DEVICES, say: "Ask them to clean the area, run it and show you where the leak starts. Then agree on the part." },
  { match: /nois|squeal|grind|knock|clunk|rattl|whin/, not: DEVICES, say: "Ask a technician to hear it with you and point to where it comes from before any part is ordered." },
  { match: /power loss|loss of power|low power|no power|rough idle|runs? rough|stall|hesitat/, not: [...HOME, ...DEVICES], say: "Ask for stored codes and the fuel pressure reading while the problem is happening." },
  { match: /electrical/, not: DEVICES, say: "Ask for the voltage at the part and the voltage drop on its ground. Many electrical faults are wiring, not the part." },
];

const FALLBACK = "Ask: “What did you test, and what was the reading?” A good shop can show you why a part has failed before you pay for it.";

const applies = (rule: Rule, kind: string, text: string) =>
  rule.match.test(text) && (!rule.and || rule.and.test(text)) && (!rule.only || rule.only.includes(kind)) && !rule.not?.includes(kind);

const plain = (...parts: string[]) => parts.join(". ").toLowerCase();

export function safetyWarnings(data: Reported): string[] {
  const text = plain(data.problemDescription, ...data.symptoms, data.errorCodes, data.shopRecommendation);
  return SAFETY.filter((rule) => applies(rule, data.equipmentType, text)).map((rule) => rule.say);
}

export function testToAskFor(data: Reported): string {
  const sources = [data.shopRecommendation, data.errorCodes, data.problemDescription, ...data.symptoms];
  for (const source of sources) {
    const rule = source.trim() && TESTS.find((r) => applies(r, data.equipmentType, plain(source)));
    if (rule) return rule.say;
  }
  return FALLBACK;
}

/** Whether there is anything to go on yet. */
export const hasProblem = (data: Reported) =>
  [data.problemDescription, data.errorCodes, data.shopRecommendation].some((s) => s.trim().length > 3) || data.symptoms.length > 0;
