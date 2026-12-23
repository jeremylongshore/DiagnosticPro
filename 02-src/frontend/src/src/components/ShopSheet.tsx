type Row = { name: string; how: string; result?: string };

/** One page for the shop: no prices, contact details or advice for the owner. */
const ShopSheet = ({ machine, tests, title: Title = "h2" }: { machine: string; tests: Row[]; title?: "h1" | "h2" }) => {
  const recorded = tests.some((test) => test.result);
  return (
    <div className="shop-sheet">
      <p><b>DiagnosticPro shop sheet</b></p>
      <Title>Please run these tests before quoting parts.</Title>
      <p>{machine}</p>
      <table>
        <thead><tr><th>Test</th>{recorded && <th>Result so far</th>}<th className="reading">Reading</th></tr></thead>
        <tbody>{tests.map((test) => (
          <tr key={test.name}><td><b>{test.name}</b><br />{test.how}</td>{recorded && <td>{test.result}</td>}<td className="reading" /></tr>
        ))}</tbody>
      </table>
      <p>Please list each part by number, new or rebuilt, with its warranty, and give labor hours and the hourly rate separately.</p>
      <div className="notes"><p><b>Technician notes</b></p><hr /><hr /><hr /></div>
      <p>AI second opinion based on the owner’s description. It does not replace your diagnosis.</p>
    </div>
  );
};

export default ShopSheet;
