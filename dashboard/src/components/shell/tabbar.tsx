import { Search } from "lucide-react"
import { isChatBotView, tabViews, type ViewId } from "@/components/shell/nav"

export function TabBar({
  view,
  onView,
  onSearch,
}: {
  view: ViewId
  onView: (view: ViewId) => void
  onSearch: () => void
}) {
  return (
    <nav className="tabbar" aria-label="Dashboard">
      {tabViews.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={(item.id === "chatbot" ? isChatBotView(view) : view === item.id) ? "true" : undefined}
          onClick={() => onView(item.id)}
        >
          <item.icon size={18} />
          {item.id === "test" ? "Test" : item.label}
        </button>
      ))}
      <button type="button" onClick={onSearch}>
        <Search size={18} />
        Search
      </button>
    </nav>
  )
}
