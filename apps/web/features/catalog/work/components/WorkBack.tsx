import Link from 'next/link'

/** «← Каталог»: where the work page is reached from. The title after it is the page's own. */
export function WorkBack({ title }: { title?: string }) {
  return (
    <nav aria-label="Навігація" className="work-crumbs">
      <Link href="/catalog" className="work-back">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Каталог
      </Link>
      {title !== undefined && (
        <>
          <span aria-hidden="true" className="work-crumbs__sep">
            /
          </span>
          <span aria-current="page" className="work-crumbs__current">
            {title}
          </span>
        </>
      )}
    </nav>
  )
}
