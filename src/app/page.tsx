import { LibraryView, type InitialFilters } from "@/components/LibraryView";
import { isOwnership, isStatus } from "@/lib/constants";
import { listBooks } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LibraryPage(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const status = one("status");
  const initial: InitialFilters = {
    q: one("q") ?? "",
    status: isStatus(status) || status === "buy" ? status : "all",
    genre: one("genre") ?? "",
    tags: one("tag") ? one("tag")!.split(",") : [],
    ownership: (one("own") ?? "").split(",").filter(isOwnership),
    year: /^\d{4}$/.test(one("year") ?? "") ? one("year")! : "",
    view: one("view") === "list" ? "list" : "grid",
  };
  const books = await listBooks();
  return <LibraryView books={books} initial={initial} />;
}
