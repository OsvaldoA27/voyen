// Carteles y libros de dominio público. El listón marca hasta dónde vas en cada uno.
const COLUMNS: [name: string, at: number][][] = [
  [
    ['caligari', 72],
    ['dracula', 34],
    ['nemo', 88],
  ],
  [
    ['tesoro', 46],
    ['mundo', 64],
    ['oz', 92],
  ],
  [
    ['kid', 80],
    ['bagdad', 40],
    ['vampires', 58],
    ['fantasma', 24],
  ],
  // Solo en pantallas anchas.
  [
    ['sherlockjr', 20],
    ['quijote', 66],
    ['hokusai', 28],
  ],
]

export const CoverWall = () => (
  <div className="wall" aria-hidden>
    {COLUMNS.map((col, c) => (
      <div key={c}>
        {col.map(([name, at], i) => (
          <figure key={name}>
            <img
              src={`/landing/art/${name}.jpg`}
              alt=""
              width={400}
              height={600}
              loading={c === 3 ? 'lazy' : 'eager'}
              fetchPriority={i < 2 ? 'high' : 'auto'}
            />
            <i style={{ height: `${at}%`, animationDelay: `${200 + (c + i) * 110}ms` }} />
          </figure>
        ))}
      </div>
    ))}
  </div>
)
