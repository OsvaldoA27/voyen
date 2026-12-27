type Paged = { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }
/** Botón para cargar lo que sigue. Se prefiere a cargar solo: no mueve la página ni esconde el final. */
export const More = ({ q, label }: { q: Paged; label: string }) =>
  q.hasNextPage ? (
    <button className="btn more" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
      {label}
    </button>
  ) : null
