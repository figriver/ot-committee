import { getBoardOverview } from '@/lib/data';
import { OverviewBoard } from '@/components/board-client';
import { PageIntro } from '@/components/page-intro';

export const dynamic = 'force-dynamic';

export default async function BoardPage() {
  let data;
  let errorMsg: string | null = null;
  try {
    data = await getBoardOverview();
  } catch (e) {
    errorMsg = (e as Error).message;
  }

  if (errorMsg) {
    return (
      <div className="wrap">
        <div className="ob-topbar">
          <h1>OT Committee Org Board</h1>
        </div>
        <p style={{ color: 'var(--danger)' }}>Could not load the board: {errorMsg}</p>
      </div>
    );
  }

  if (!data || data.divisions.length === 0) {
    return (
      <div className="wrap">
        <div className="ob-topbar">
          <h1>OT Committee Org Board</h1>
        </div>
        <p>No board data yet. Apply the migrations, then reload.</p>
      </div>
    );
  }

  // The account bar comes from app/board/layout.tsx, so the strip is the first
  // thing this page itself draws.
  //
  // The board has no content wrapper to sit inside — it is a full-bleed tree —
  // so the strip gets `.ob-introwrap`, which is the same centred 1280 inset as
  // the board's own `.ob-topbar` heading below it (Fig, 2026-12-11: it should
  // line up with the page, not with the screen edge).
  return (
    <>
      <div className="ob-introwrap">
        <PageIntro />
      </div>
      <OverviewBoard data={data} />
    </>
  );
}
