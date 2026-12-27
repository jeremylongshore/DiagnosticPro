// Fixed warnings for people doing their own repairs. The AI only points at a
// danger; the words are ours and never change from report to report. A keyword
// check adds any danger the AI missed: a warning too many is better than one
// too few. Sources, read December 2026:
// - refrigerant: epa.gov/section608 technician certification requirements;
//   epa.gov/mvac regulatory requirements for MVAC system servicing
// - high voltage: afdc.energy.gov/vehicles/electric-maintenance
// - gas: portal.ct.gov/pura (natural gas, propane), kcc.ks.gov natural gas safety
// - hydraulics: hse.gov.uk hydraulic injection injury; hsrm.umn.edu hydraulic safety
// - raised machine: productsafety.gov.au vehicle support stands guide
// - engine exhaust: cdc.gov/carbon-monoxide/about; cpsc.gov Carbon Monoxide
//   Information Center
// - spark ignition: Audi A1 workshop manual, injection and ignition safety
//   precautions; Astemo ignition coil replacement instructions
// - automatic start: Generac 8-20 kW air-cooled home standby owner's manual
// - airbags: service.tesla.com SRS precautions (maker procedure, trained people)

const WARNINGS = {
  brakes: {
    title: 'Brakes',
    text: 'A mistake here can leave you unable to stop. If you are unsure of any step, have the machine towed to a shop. Use only the brake fluid named on the reservoir cap or in the manual. Wear eye protection and gloves, because brake fluid harms eyes and skin. Keep it off the pads, discs and tires, and replace any pad it soaks. When you finish, pump the pedal or lever that works the brake you repaired until it is firm, then test at walking speed, away from people and traffic. If it feels spongy, sinks or is unusually hard to press, do not drive. On air brakes, never open a spring brake chamber. The spring inside can kill.',
    words: /\b(?:brak(?:e|es|ing)|calipers?|master cylinder|abs (?:module|pump|sensor))\b/i,
    not: /\b(?:parking|engine|exhaust|jake) brakes?\b|\bbrakes? (?:cleaner|pedal|lights?|light switch|warning|or steering warning)\b|\bbrake (?:set|applied)(?=[.,;)\"]| and\b)|\b(?:set|apply|press|hold|release) the brakes?(?=[.,;)\"]| and\b)/gi,
  },
  steering: {
    title: 'Steering and suspension',
    text: 'A loose or wrongly fitted part can make you lose control. Springs and struts store enough force to kill, so never take one apart without the right compressor and the maker’s steps. Tighten every fastener to the service manual figure and get the alignment checked before normal driving.',
    words: /\b(?:steering|suspension|ball joints?|tie rods?|control arms?|struts?|coil springs?|leaf springs?|kingpins?|wheel bearings?|wheel hubs?)\b/i,
    not: /\bsteering (?:wheel|warning|levers?|angle)\b/gi,
  },
  airbags: {
    title: 'Airbags',
    text: 'An airbag or seat-belt tensioner can go off while you work and seriously hurt you. Never put a meter or test light on its wiring. Follow the maker’s power-down steps and waiting time for your exact model before you unplug or remove anything near it. If you do not have those steps, leave this part to a shop.',
    words: /\b(?:air ?bags?|srs|clock ?springs?|seat ?belt (?:pre)?tensioners?|pretensioners?)\b/i,
    not: /\bair ?bag suspension\b/gi,
  },
  fuel: {
    title: 'Fuel',
    text: 'Fuel vapor can catch fire from a spark you never see. Work outside, away from flames, heaters and pilot lights. Relieve the fuel pressure the way the service manual says before you open a line. Keep a fire extinguisher rated for fuel beside you, and check for leaks before you start the engine.',
    words: /\b(?:fuel (?:lines?|pumps?|rails?|tanks?|filters?|injectors?|hoses?|pressure)|injectors?|carburetors?|gas(?:oline)? tank)\b/i,
    not: /\bfuel pressure sensors?\b/gi,
  },
  ignition: {
    title: 'Spark ignition',
    text: 'A spark ignition makes thousands of volts. It can shock you badly. If you have a pacemaker or another heart device, leave this work to someone else. Stop the engine and turn the ignition off before you touch a coil, plug or plug wire. Never touch any of them while the engine cranks or runs.',
    words: /\b(?:spark plugs?|plug wires?|spark plug wires?|ignition (?:coils?|modules?|wires?|leads?)|coil(?:[- ]on[- ]plug| boots?| packs?)|distributor cap|magnetos?)\b/i,
  },
  high_voltage: {
    title: 'High voltage',
    text: 'Hybrid and electric systems run at hundreds of volts and can kill. On vehicles the high-voltage cables are usually orange; on other machines they can be any color. Do not cut, unplug or probe them, and do not open anything they connect to, even with the machine off. That stage belongs to a technician trained on high voltage.',
    words: /\b(?:high[- ]voltage|hybrid battery|traction battery|drive battery|inverters?|orange cables?)\b/i,
    not: /\bhigh[- ]voltage (?:spark|ignition|igniter|coil)\b/gi,
  },
  auto_start: {
    title: 'Automatic start',
    text: 'A standby generator can start by itself at any time, without warning. Shutting off the building power makes it start. Before anyone reaches into it, turn off the generator’s own switch first, then shut it down and disconnect its battery exactly as its manual says. If you do not have the manual, leave the work to a generator technician.',
    words: /\b(?:standby generators?|transfer switch(?:es)?|home generators?|whole[- ]house generators?)\b/i,
  },
  mains: {
    title: 'Mains electricity',
    text: 'Building power can kill. Turn it off at the breaker or disconnect and keep it off. A capacitor can still hold a dangerous charge and a tester can be wrong, so leave work inside a panel or cabinet to someone trained to prove it is dead. If a breaker keeps tripping, leave it off. Do not keep resetting it.',
    words: /\b(?:breakers?|contactors?|capacitors?|compressor windings?|120 ?v(?:olts?|ac)?|240 ?v(?:olts?|ac)?|230 ?v(?:olts?|ac)?|shore power|line voltage)\b/i,
    not: /\bbreaker bars?\b/gi,
  },
  gas: {
    title: 'Gas or propane',
    text: 'If you smell gas, stop. Do not touch a switch or light anything. Get everyone outside, then call the gas company or 911 from a safe distance. Never look for a leak with a flame. Work on gas lines and gas valves belongs to a licensed gas technician.',
    words: /\b(?:propane|natural gas|lp ?gas|gas (?:valves?|lines? to the (?:furnace|heater)|furnaces?|burners?|supply|leaks?)|pilot lights?)\b/i,
  },
  refrigerant: {
    title: 'Refrigerant',
    text: 'It is against federal law to release refrigerant on purpose. Opening the sealed cooling circuit of a home or business unit is work for an EPA-certified technician, and so is any paid work on a vehicle’s air conditioning. Refrigerant can also freeze your skin and eyes. Leave that stage to a certified technician.',
    words: /\b(?:refrigerants?|freon|r-?(?:22|134a|410a|32|454b|1234yf)|a\/?c compressor|evaporator coils?|condenser coils?|schrader|recharg(?:e|ing) the (?:a\/?c|system))\b/i,
  },
  hydraulics: {
    title: 'High-pressure fluid',
    text: 'A pinhole leak can drive fluid through your skin. The wound may look small, but it is an emergency: go to a hospital at once and say it is a fluid injection injury. Never feel for a leak with your hand. Lower and block the equipment, stop the engine and release the pressure before you open a line.',
    words: /\b(?:hydraulic (?:lines?|hoses?|pumps?|cylinders?|pressure|system|fluid|leaks?|valves?)|common[- ]rail|high-pressure (?:fuel|pump|line|oil))\b/i,
  },
  raised: {
    title: 'Working under a raised machine',
    text: 'Never get under anything held up only by a jack. Never jack up a vehicle that is sitting on ramps. Support a machine only the way its maker says. For a vehicle, that means hard, level ground, blocked wheels, and rated stands at the maker’s lift points. Push on the machine to prove it is steady before you go under. Lock a raised deck, bucket or boom with the maker’s safety lock or support, and never trust the hydraulics alone to hold it.',
    words: /\b(?:jack stands?|jack(?:ed)? (?:it )?up|floor jack|lift(?:ed)? the (?:car|truck|vehicle|machine|mower|front|rear)|rais(?:e|ed|ing) the (?:car|truck|vehicle|machine|mower|deck|front|rear|boom|bucket|cab)|under(?:neath)? the (?:car|truck|vehicle|machine|mower|deck|cab)|drop the (?:pan|tank|transmission))\b/i,
  },
  exhaust: {
    title: 'Running an engine',
    text: 'Engine exhaust contains carbon monoxide. You cannot see or smell it, and it can kill. Run any engine outside, never in a garage, shed or other closed space, even with the door open. Keep it away from windows, doors and vents, and keep a generator more than 20 feet from them. If you feel dizzy, sick or weak, get to fresh air at once and call 911. Keep hands, hair and sleeves clear of moving belts, fans and propellers.',
    words: /\b(?:(?:(?:re)?start(?:ing)?|run(?:ning)?|warm(?:ing)?(?: up)?|crank(?:ing)?|idl(?:e|ing)|rev(?:ving)?) (?:up )?(?:the |your |an? )?(?:cold |warm )?(?:engine|car|truck|mower|generator|outboard|bike|motorcycle|boat)|engine (?:is )?(?:running|idling|at idle)|(?:hot|cold|warm|at) idle|generator)\b/i,
    not: /\b(?:before|do not|don[’']t|never|without) (?:you )?(?:re)?(?:start|run)(?:ning|ing)? the (?:engine|car|truck|mower)\b/gi,
  },
};

const DANGERS = Object.keys(WARNINGS);

/** Every danger the AI named or the text mentions, in our fixed order. */
function findDangers(named, text) {
  return DANGERS.filter((key) => {
    if (named.includes(key)) return true;
    const { words, not } = WARNINGS[key];
    return words.test(not ? text.replace(not, ' ') : text);
  });
}

const warningsFor = (dangers) => DANGERS.filter((key) => dangers.includes(key)).map((key) => ({ key, title: WARNINGS[key].title, text: WARNINGS[key].text }));

module.exports = { DANGERS, findDangers, warningsFor };
