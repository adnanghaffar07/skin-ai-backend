/* Clara's product range: 70 active products from 21 brands (counts from the live catalogue). */
const BRANDS = [
  "Badger",
  "BYOMA",
  "CeraVe",
  "Cetaphil",
  "Colorescience",
  "DRMTLGY",
  "Drunk Elephant",
  "EltaMD",
  "Good Molecules",
  "La Roche-Posay",
  "L’Oréal",
  "Mario Badescu",
  "Naturium",
  "Neutrogena",
  "Pixi",
  "Sun Bum",
  "Supergoop!",
  "The INKEY List",
  "The Ordinary",
  "Vanicream",
  "Versed",
];

const CATEGORIES = [
  { t: "Cleansers", d: "Gentle foaming, creamy and hydrating cleansers for every skin type.", n: 17 },
  { t: "Moisturisers", d: "Light gels for oily skin and rich creams for dry skin.", n: 21 },
  { t: "Serums", d: "Niacinamide, azelaic acid, vitamin C, retinol, peptides and hyaluronic acid.", n: 12 },
  { t: "Sunscreens", d: "Mineral and lightweight daily SPF from 30 to 60+, including tinted options.", n: 17 },
  { t: "Exfoliants", d: "Gentle toners and a BHA liquid exfoliant.", n: 3 },
];

export default function Brands() {
  return (
    <section className="brands chapter chapter--lift" id="brands" aria-labelledby="brands-title">
      <div className="container brands__head">
        <p className="eyebrow">Brands and products</p>
        <h2 id="brands-title" className="h2">
          70 products from 21 brands <em className="accent">you already know.</em>
        </h2>
        <p className="lead">
          Clara picks from a carefully chosen range of cleansers, moisturisers, serums, sunscreens and exfoliants, from
          brands you’ll recognise.
        </p>
      </div>

      <ul className="brands__strip" aria-label="Brands in Clara">
        {BRANDS.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>

      <ul className="container brands__grid">
        {CATEGORIES.map((c) => (
          <li key={c.t} className="brands__card">
            <h3 className="h3">{c.t}</h3>
            <p>{c.d}</p>
            <span className="brands__count">{c.n} products</span>
          </li>
        ))}
      </ul>

      <p className="container note brands__fine">
        Prices follow the stores and can change. Brand names belong to their owners and do not mean the brand endorses
        Clara.
      </p>
    </section>
  );
}
