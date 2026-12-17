# ADR-0008: Avatar data model and phasing

- Status: Accepted
- Date: 2026-12-17

## Context
Players should eventually be able to choose a preset avatar, build their own, or upload a photo. Photo uploads carry moderation and privacy risk, especially in a family product ([ADR-0009](0009-children-and-privacy.md)).

## Decision

### One data model from day one
```ts
type Avatar =
  | { kind: "preset";  presetId: string }
  | { kind: "builder"; config: AvatarConfig }            // layered SVG parts + colours; versioned schema
  | { kind: "upload";  assetPath: string; status: "pending" | "approved" | "rejected" };

type Cosmetics = { frame?: string; aura?: string; badge?: string };  // progression rewards, independent of the avatar
```
This is stored as JSON validated by `contracts`. Rendering goes through one `<Avatar>` component that handles all three kinds. If an upload isn't approved, the player is shown with a fallback preset.

### Phasing
| Phase | Capability |
|---|---|
| 1 | **Presets only**: an original set of about 16–24 illustrated avatars in the BrainBrawl style ([ADR-0010](0010-visual-identity-and-assets.md)) |
| 3 | **Avatar builder**: our own layered SVG parts. The config is small, scales to any size, and can map to 3D later |
| 3 | **Photo upload** (adults or account holders only), done with full privacy design |
| Later | Optional "stylize my photo" via an image model, with explicit consent |

### Upload pipeline (Phase 3 design baseline)
1. The phone crops and resizes the image.
2. It uploads to a **private** bucket through a short-lived signed URL.
3. The server re-encodes it to WebP at fixed sizes and **strips EXIF/GPS metadata**.
4. The image is checked with `omni-moderation`.
5. Only approved images become visible to other players.

Also required:
- Size and type limits, and rate limits.
- A report button, and a host "remove" action.
- Retention rules, with guest uploads expiring with the room.

## Consequences
- No data migration when the builder or uploads arrive.
- Cosmetics (streak aura, champion crown) work the same on every avatar kind.

## Alternatives considered
- **Storing only an image URL**: can't support builder configs or 3D mapping.
- **Uploads in the MVP**: rejected for moderation and child-safety reasons.
- **Third-party avatar libraries**: licences vary per style and the look wouldn't be ours. We may use one only as a placeholder during development.
