import { useState } from 'react';
import { Camera, Lock, Pencil, Trash2, UserPlus, X } from 'lucide-react';
import type { Memory, Person } from '../types';
import { compressImageToDataUrl } from '../lib/mediaVault';
import { PersonAvatar } from './PersonAvatar';

interface PeopleViewProps {
  people: Person[];
  memories: Memory[];
  isAuthorizedAdmin: boolean;
  onAddPerson: (data: {
    name: string;
    relationship: string;
    notes: string;
    avatarAssetKey?: string;
    avatarDataUrl?: string;
  }) => void;
  onUpdatePerson: (
    id: string,
    patch: Partial<Person>,
    avatarDataUrl?: string
  ) => void;
  onDeletePerson: (id: string) => void;
  onFilterByPerson: (personId: string) => void;
}

const MAX_AVATAR_BYTES = 740000;

async function compressProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  const firstPass = await compressImageToDataUrl(file, 640, 0.82);
  if (firstPass.dataUrl.length <= MAX_AVATAR_BYTES) {
    return firstPass.dataUrl;
  }
  const secondPass = await compressImageToDataUrl(file, 480, 0.72);
  if (secondPass.dataUrl.length <= MAX_AVATAR_BYTES) {
    return secondPass.dataUrl;
  }
  throw new Error('Image is still too large after compression. Choose a smaller photo.');
}

export function PeopleView({
  people,
  memories,
  isAuthorizedAdmin,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onFilterByPerson,
}: PeopleViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [notes, setNotes] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRelationship, setEditRelationship] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | undefined>(undefined);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [cardError, setCardError] = useState<{ id: string; msg: string } | null>(null);

  const handleNewAvatarUpload = async (file: File | null) => {
    if (!file || !isAuthorizedAdmin) return;
    setFormError(null);
    try {
      const dataUrl = await compressProfilePhoto(file);
      setAvatarPreview(dataUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not read image.');
    }
  };

  const handleDirectAvatarUpdate = async (person: Person, file: File | null) => {
    if (!file || !isAuthorizedAdmin) return;
    setCardError(null);
    setUploadingId(person.id);
    try {
      const dataUrl = await compressProfilePhoto(file);
      if (editingId === person.id) {
        setEditAvatarPreview(dataUrl);
      } else {
        onUpdatePerson(
          person.id,
          {
            avatarAssetKey: `cloud:${person.id}`,
            hasCloudAvatar: true,
          },
          dataUrl
        );
      }
    } catch (err) {
      setCardError({
        id: person.id,
        msg: err instanceof Error ? err.message : 'Could not update profile picture.',
      });
    } finally {
      setUploadingId(null);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin) return;
    if (!name.trim()) return;
    onAddPerson({
      name: name.trim(),
      relationship: relationship.trim() || 'Featured Person',
      notes: notes.trim(),
      avatarDataUrl: avatarPreview,
    });
    setName('');
    setRelationship('');
    setNotes('');
    setAvatarPreview(undefined);
    setFormError(null);
    setShowAdd(false);
  };

  const startEditing = (person: Person) => {
    if (!isAuthorizedAdmin) return;
    setCardError(null);
    setEditingId(person.id);
    setEditName(person.name);
    setEditRelationship(person.relationship || '');
    setEditNotes(person.notes || '');
    setEditAvatarPreview(undefined);
  };

  const handleSaveEdit = (person: Person) => {
    if (!isAuthorizedAdmin) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setCardError({ id: person.id, msg: 'Profile name is required.' });
      return;
    }
    const patch: Partial<Person> = {
      name: trimmedName,
      relationship: editRelationship.trim() || 'Archive Owners',
      notes: editNotes.trim(),
    };
    if (editAvatarPreview) {
      patch.avatarAssetKey = `cloud:${person.id}`;
      patch.hasCloudAvatar = true;
    }
    onUpdatePerson(person.id, patch, editAvatarPreview);
    setEditingId(null);
    setEditAvatarPreview(undefined);
    setCardError(null);
  };

  const totalUnrecognized = memories.reduce(
    (sum, m) => sum + m.faces.filter((f) => !f.personId).length,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            People &amp; Recognition
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {people.length} reference {people.length === 1 ? 'profile' : 'profiles'} · {totalUnrecognized} unidentified faces
          </p>
        </div>

        {isAuthorizedAdmin ? (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] self-start whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Profile
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 self-start">
            <Lock className="h-3.5 w-3.5" />
            Admin-only profile updates
          </div>
        )}
      </div>

      {showAdd && isAuthorizedAdmin && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Add Person Profile
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              aria-label="Close add profile form"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name or nickname"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Relationship
              </label>
              <input
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Family, Friend, Partner"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Recognition Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Helpful description for this profile…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {avatarPreview && (
                <img
                  src={avatarPreview}
                  alt="New profile preview"
                  className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <Camera className="h-3.5 w-3.5" />
                <span>{avatarPreview ? 'Change reference photo' : 'Upload reference photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleNewAvatarUpload(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setFormError(null);
                  setAvatarPreview(undefined);
                }}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                Save Profile
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {people.map((person) => {
          const appearances = memories.filter((m) => m.personIds.includes(person.id)).length;
          const faceBoxes = memories.reduce(
            (sum, m) => sum + m.faces.filter((f) => f.personId === person.id).length,
            0
          );
          const isEditing = editingId === person.id;
          const isUploading = uploadingId === person.id;
          const errorForCard = cardError?.id === person.id ? cardError.msg : null;
          const previewAvatar = isEditing && editAvatarPreview ? editAvatarPreview : null;

          return (
            <article
              key={person.id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-start gap-4">
                <div className="relative shrink-0">
                  {previewAvatar ? (
                    <img
                      src={previewAvatar}
                      alt={person.name}
                      className="h-16 w-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <PersonAvatar
                      person={person}
                      className="h-16 w-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                      fallbackClassName="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-xl font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    />
                  )}
                  {isAuthorizedAdmin && (
                    <label
                      title={`Update profile picture for ${person.name}`}
                      className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#1E40AF] text-white shadow-sm hover:bg-[#1E3A8A] dark:border-[#111827] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploading}
                        aria-label={`Update profile picture for ${person.name}`}
                        className="sr-only"
                        onChange={(e) => {
                          void handleDirectAvatarUpdate(person, e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {person.name}
                      </h2>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {person.relationship}
                      </div>
                    </div>
                    {isAuthorizedAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeletePerson(person.id)}
                        aria-label={`Remove ${person.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {appearances} memories · {faceBoxes} face boxes linked
                  </div>

                  {isAuthorizedAdmin && (
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                      <Camera className="h-3 w-3" />
                      <span>{isUploading ? 'Updating photo…' : 'Update picture'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploading}
                        className="sr-only"
                        onChange={(e) => {
                          void handleDirectAvatarUpdate(person, e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {errorForCard && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {errorForCard}
                </p>
              )}

              {isEditing && isAuthorizedAdmin ? (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Profile Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Role / Relationship
                      </label>
                      <input
                        type="text"
                        value={editRelationship}
                        onChange={(e) => setEditRelationship(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Profile Description / Cues
                    </label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditAvatarPreview(undefined);
                        setCardError(null);
                      }}
                      className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(person)}
                      className="rounded-lg bg-[#1E40AF] px-3 py-1 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
                    >
                      Save Profile
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {person.notes || 'No recognition cues recorded yet.'}
                </p>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800 text-xs">
                {isAuthorizedAdmin ? (
                  <button
                    type="button"
                    onClick={() => startEditing(person)}
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit profile
                  </button>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500">Read-only</span>
                )}
                <button
                  type="button"
                  onClick={() => onFilterByPerson(person.id)}
                  className="font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
                >
                  View {appearances} memories
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
