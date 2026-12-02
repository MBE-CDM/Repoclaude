"use client";

import * as React from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { importProductImageAction, uploadProductImagesAction } from "@/features/products/actions";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

export type ManagedImage = { url: string; alt?: string | null };

/**
 * Gestion des images d'un produit :
 *  - glisser-déposer ou sélection de fichiers (plusieurs à la fois) ;
 *  - import depuis le lien d'une image fournisseur ;
 *  - réordonnancement par glisser-déposer (ou flèches, au clavier) ;
 *  - la première image est l'image principale.
 */
export function ImageManager({
  images,
  onChange,
}: {
  images: ManagedImage[];
  onChange: (images: ManagedImage[]) => void;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [importUrl, setImportUrl] = React.useState("");
  const [dragOver, setDragOver] = React.useState(false);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Référence à jour : les envois asynchrones ajoutent à la liste courante
  const imagesRef = React.useRef(images);
  imagesRef.current = images;

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    setUploading(true);
    const fd = new FormData();
    list.forEach((f) => fd.append("files", f));
    try {
      const result = await uploadProductImagesAction(fd);
      notify(result);
      if (result.data) onChange([...imagesRef.current, ...result.data]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function importFromUrl() {
    if (!importUrl.trim()) return;
    setImporting(true);
    try {
      const result = await importProductImageAction(importUrl.trim());
      notify(result);
      if (result.data) {
        onChange([...imagesRef.current, result.data]);
        setImportUrl("");
      }
    } finally {
      setImporting(false);
    }
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  return (
    <div className="space-y-5">
      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6" aria-label="Images du produit">
          {images.map((img, i) => (
            <li
              key={img.url}
              draggable
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragIndex !== null) move(dragIndex, i);
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={cn(
                "group relative cursor-grab active:cursor-grabbing",
                dragIndex === i && "opacity-40",
              )}
            >
              <div className="relative aspect-[4/5] bg-secondary">
                <Image
                  src={img.url}
                  alt={img.alt ?? ""}
                  fill
                  sizes="160px"
                  unoptimized={img.url.endsWith(".svg")}
                  className="object-cover"
                />
              </div>
              {i === 0 && (
                <span className="eyebrow absolute left-1.5 top-1.5 bg-card px-1.5 py-0.5 text-[0.55rem]">
                  Principale
                </span>
              )}
              <button
                type="button"
                onClick={() => onChange(images.filter((_, j) => j !== i))}
                className="absolute right-1.5 top-1.5 bg-card p-1 opacity-80 hover:opacity-100"
                aria-label={`Retirer l'image ${i + 1}`}
              >
                <X className="size-3.5" />
              </button>
              <div className="mt-1 flex justify-between">
                <button
                  type="button"
                  onClick={() => move(i, i - 1)}
                  disabled={i === 0}
                  className="p-1 disabled:opacity-20"
                  aria-label="Déplacer à gauche"
                >
                  <ArrowLeft className="size-3.5" />
                </button>
                <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <button
                  type="button"
                  onClick={() => move(i, i + 1)}
                  disabled={i === images.length - 1}
                  className="p-1 disabled:opacity-20"
                  aria-label="Déplacer à droite"
                >
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div
        onDragOver={(e) => {
          if (dragIndex !== null) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (dragIndex !== null) return;
          e.preventDefault();
          setDragOver(false);
          void upload(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 border border-dashed border-foreground/30 px-6 py-8 text-center transition-colors",
          dragOver && "border-foreground bg-secondary",
        )}
      >
        {uploading ? (
          <Loader2 className="size-6 animate-spin stroke-[1.25]" />
        ) : (
          <ImagePlus className="size-6 stroke-[1.25]" />
        )}
        <p className="text-sm">
          {uploading ? "Traitement des images…" : "Glissez vos photos ici"}
          <span className="block text-xs text-muted-foreground">
            JPEG, PNG, WebP · 10 Mo max · recadrées automatiquement en 4:5
          </span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="sr-only"
          id="product-images-input"
          onChange={(e) => e.target.files && void upload(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          Choisir des fichiers
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1">
          <span className="eyebrow mb-1 flex items-center gap-1.5 text-muted-foreground">
            <Link2 className="size-3" /> Importer depuis un lien fournisseur
          </span>
          <input
            type="url"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void importFromUrl();
              }
            }}
            placeholder="https://…/photo.jpg"
            className="h-10 w-full border-0 border-b border-foreground/30 bg-transparent text-sm font-light focus-visible:border-foreground focus-visible:outline-none"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={importing}
          onClick={() => void importFromUrl()}
        >
          Importer
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        N&apos;utilisez que des photos dont vous avez les droits (vos photos ou celles qu&apos;un fournisseur
        vous autorise à réutiliser).
      </p>
    </div>
  );
}
