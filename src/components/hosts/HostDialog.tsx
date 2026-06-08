"use client"
import { useState, useEffect } from "react"
import { invoke } from "@tauri-apps/api/core"
import type { Host, AuthType } from "@/lib/types"
import { useStore } from "@/lib/store"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface Props {
  open: boolean
  host?: Host | null
  onOpenChange: (open: boolean) => void
  onSave: (data: Partial<Host> & { plainPassword?: string; plainKey?: string; plainPassphrase?: string }) => Promise<void>
}

export function HostDialog({ open, host, onOpenChange, onSave }: Props) {
  const { groups } = useStore()
  const [label, setLabel] = useState("")
  const [hostname, setHostname] = useState("")
  const [port, setPort] = useState("22")
  const [username, setUsername] = useState("")
  const [groupId, setGroupId] = useState<string>("none")
  const [authType, setAuthType] = useState<AuthType>("password")
  const [password, setPassword] = useState("")
  const [privateKey, setPrivateKey] = useState("")
  const [passphrase, setPassphrase] = useState("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setLabel(host?.label ?? "")
      setHostname(host?.host ?? "")
      setPort(String(host?.port ?? 22))
      setUsername(host?.username ?? "")
      setGroupId(host?.group_id ?? "none")
      setAuthType(host?.auth_type ?? "password")
      setPassword("")
      setPrivateKey("")
      setPassphrase("")
      setNotes(host?.notes ?? "")
    }
  }, [host, open])

  async function handleSave() {
    if (!label.trim() || !hostname.trim() || !username.trim()) return
    setSaving(true)
    try {
      // Encrypt sensitive fields before saving
      const passwordEnc = password
        ? await invoke<string>("encrypt_data", { data: password })
        : host?.password_enc
      const privateKeyEnc = privateKey
        ? await invoke<string>("encrypt_data", { data: privateKey })
        : host?.private_key_enc
      const passphraseEnc = passphrase
        ? await invoke<string>("encrypt_data", { data: passphrase })
        : host?.passphrase_enc

      await onSave({
        label: label.trim(),
        host: hostname.trim(),
        port: parseInt(port) || 22,
        username: username.trim(),
        group_id: groupId === "none" ? null : groupId,
        auth_type: authType,
        password_enc: authType === "password" ? passwordEnc : undefined,
        private_key_enc: (authType === "key" || authType === "key_password") ? privateKeyEnc : undefined,
        passphrase_enc: authType === "key_password" ? passphraseEnc : undefined,
        notes: notes.trim() || undefined,
        tags: host?.tags ?? "[]",
      })
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  const isValid = label.trim() && hostname.trim() && username.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{host ? "Edit Host" : "New Host"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Basic info */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label>Label *</Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="My Server"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>Hostname / IP *</Label>
              <Input
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder="192.168.1.1"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Port</Label>
              <Input
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="22"
                type="number"
                min={1}
                max={65535}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Username *</Label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="root"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Group</Label>
              <Select value={groupId} onValueChange={setGroupId}>
                <SelectTrigger>
                  <SelectValue placeholder="No group" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No group</SelectItem>
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Auth */}
          <div className="space-y-3">
            <Label>Authentication</Label>
            <Tabs value={authType} onValueChange={(v) => setAuthType(v as AuthType)}>
              <TabsList className="w-full">
                <TabsTrigger value="password" className="flex-1">Password</TabsTrigger>
                <TabsTrigger value="key" className="flex-1">Private Key</TabsTrigger>
                <TabsTrigger value="key_password" className="flex-1">Key + Passphrase</TabsTrigger>
              </TabsList>

              <TabsContent value="password" className="mt-3 space-y-1.5">
                <Label className="text-muted-foreground text-xs">
                  {host?.password_enc ? "Leave blank to keep existing password" : "Password"}
                </Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={host?.password_enc ? "••••••••" : "Enter password"}
                />
              </TabsContent>

              <TabsContent value="key" className="mt-3 space-y-1.5">
                <Label className="text-muted-foreground text-xs">
                  {host?.private_key_enc ? "Leave blank to keep existing key" : "Private Key (PEM)"}
                </Label>
                <Textarea
                  value={privateKey}
                  onChange={(e) => setPrivateKey(e.target.value)}
                  placeholder={host?.private_key_enc ? "Existing key saved" : "-----BEGIN RSA PRIVATE KEY-----\n..."}
                  rows={5}
                  className="font-mono text-xs"
                />
              </TabsContent>

              <TabsContent value="key_password" className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-muted-foreground text-xs">
                    {host?.private_key_enc ? "Leave blank to keep existing key" : "Private Key (PEM)"}
                  </Label>
                  <Textarea
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder={host?.private_key_enc ? "Existing key saved" : "-----BEGIN RSA PRIVATE KEY-----\n..."}
                    rows={4}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-muted-foreground text-xs">
                    {host?.passphrase_enc ? "Leave blank to keep existing passphrase" : "Key passphrase"}
                  </Label>
                  <Input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder={host?.passphrase_enc ? "••••••••" : "Enter passphrase"}
                  />
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes…"
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={!isValid || saving}>
            {saving ? "Saving…" : host ? "Save" : "Add Host"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
