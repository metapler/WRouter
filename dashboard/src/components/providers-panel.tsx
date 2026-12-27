import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { api, type Provider } from "@/lib/api"

const emptyForm = { name: "", baseUrl: "", apiKey: "", models: "" }

async function copyValue(value: string, success: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(success)
  } catch {
    toast.error("Could not copy. Select the value and copy it manually.")
  }
}

function maskApiKey(value: string) {
  if (!value) return "(none)"
  const visible = value.slice(0, Math.min(8, value.length))
  return `${visible}••••`
}

export function ProvidersPanel({
  providers,
  onReload,
}: {
  providers: Provider[]
  onReload: () => Promise<void>
}) {
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState("")
  const [wizardOpen, setWizardOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Provider | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; baseUrl?: string; models?: string }>({})

  function clearErrors() {
    setSaveError("")
    setFieldErrors({})
  }

  function openCreate() {
    setEditId("")
    setForm(emptyForm)
    clearErrors()
    setWizardOpen(true)
  }

  function startEdit(provider: Provider) {
    setEditId(provider.id)
    setForm({
      name: provider.name,
      baseUrl: provider.baseUrl,
      apiKey: provider.apiKey || "",
      models: provider.models.join("\n"),
    })
    clearErrors()
    setWizardOpen(true)
  }

  function closeWizard() {
    setWizardOpen(false)
    setEditId("")
    setForm(emptyForm)
    clearErrors()
  }

  function updateForm(patch: Partial<typeof emptyForm>) {
    setForm((current) => ({ ...current, ...patch }))
    clearErrors()
  }

  async function save() {
    const models = form.models.split(/\n+/).map((item) => item.trim()).filter(Boolean)
    const nextErrors = {
      name: form.name.trim() ? undefined : "Enter a provider name.",
      baseUrl: form.baseUrl.trim() ? undefined : "Enter a base URL.",
      models: models.length ? undefined : "Enter at least one Model ID.",
    }
    if (nextErrors.name || nextErrors.baseUrl || nextErrors.models) {
      setFieldErrors(nextErrors)
      setSaveError("Enter a provider name, base URL, and at least one Model ID.")
      return
    }
    const body: Record<string, unknown> = {
      name: form.name.trim(),
      baseUrl: form.baseUrl.trim(),
      models,
      apiKey: form.apiKey.trim(),
    }
    setSaving(true)
    clearErrors()
    try {
      if (editId) {
        await api("/api/admin/providers/update", {
          method: "POST",
          body: JSON.stringify({ id: editId, ...body }),
        })
        toast.success("Provider updated.")
      } else {
        await api("/api/admin/providers", { method: "POST", body: JSON.stringify(body) })
        toast.success("Provider saved.")
      }
      closeWizard()
      await onReload()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save the provider"
      setSaveError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      await api("/api/admin/providers/delete", {
        method: "POST",
        body: JSON.stringify({ id: pendingDelete.id }),
      })
      if (editId === pendingDelete.id) closeWizard()
      setPendingDelete(null)
      toast.success("Provider deleted.")
      await onReload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete the provider")
    }
  }

  return (
    <div className="grid gap-3">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Direct API providers</CardTitle>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void onReload()}>
              Refresh
            </Button>
            <Button size="sm" onClick={openCreate}>
              Add New Provider
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3">
          {providers.length === 0 ? (
            <p className="text-muted-foreground text-sm">No Direct API providers yet.</p>
          ) : (
            providers.map((provider) => (
              <div key={provider.id} className="rounded-2xl border p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="provider-card-body min-w-0">
                    <div className="font-medium">{provider.name}</div>
                    {provider.models.map((model) => (
                      <button
                        key={model}
                        type="button"
                        className="model-name font-mono text-sm"
                        onClick={() => void copyValue(model, "Model ID copied.")}
                      >
                        {model}
                      </button>
                    ))}
                    <div className="text-muted-foreground font-mono text-xs break-all">{provider.baseUrl}</div>
                    <div className="text-muted-foreground font-mono text-xs">{maskApiKey(provider.apiKey)}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => startEdit(provider)}>
                      Edit
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => setPendingDelete(provider)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={wizardOpen} onOpenChange={(open) => !open && closeWizard()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editId ? "Edit provider" : "Add New Provider"}</DialogTitle>
            <DialogDescription>
              Enter the provider name, base URL, API key, and Model ID.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="provName">Provider name</Label>
              <Input
                id="provName"
                value={form.name}
                onChange={(e) => updateForm({ name: e.target.value })}
                placeholder="OpenRouter"
                aria-invalid={Boolean(fieldErrors.name) || undefined}
              />
              {fieldErrors.name ? <p className="text-destructive-foreground text-sm">{fieldErrors.name}</p> : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="provUrl">Base URL</Label>
              <Input
                id="provUrl"
                value={form.baseUrl}
                onChange={(e) => updateForm({ baseUrl: e.target.value })}
                placeholder="https://openrouter.ai/api/v1"
                aria-invalid={Boolean(fieldErrors.baseUrl) || undefined}
              />
              {fieldErrors.baseUrl ? <p className="text-destructive-foreground text-sm">{fieldErrors.baseUrl}</p> : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="provKey">API key (optional for a local upstream)</Label>
              <Input
                id="provKey"
                type="text"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                value={form.apiKey}
                onChange={(e) => updateForm({ apiKey: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="provModels">Model ID, one per line</Label>
              <Textarea
                id="provModels"
                className="font-mono"
                value={form.models}
                onChange={(e) => updateForm({ models: e.target.value })}
                placeholder={"openai/gpt-4o\nanthropic/claude-3.5-sonnet"}
                aria-invalid={Boolean(fieldErrors.models) || undefined}
              />
              {fieldErrors.models ? <p className="text-destructive-foreground text-sm">{fieldErrors.models}</p> : null}
            </div>
          </div>
          {saveError ? (
            <p role="alert" className="text-destructive-foreground text-sm">
              {saveError}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={closeWizard}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "Saving..." : editId ? "Update provider" : "Save provider"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(pendingDelete)} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete provider?</DialogTitle>
            <DialogDescription>
              {pendingDelete ? `${pendingDelete.name} will be removed from the gateway.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void confirmDelete()}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
