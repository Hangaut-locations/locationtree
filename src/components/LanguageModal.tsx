import type React from "react";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { LANGUAGES } from "../lib/language";

interface LanguageModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
  onLanguageChange: (code: string) => void;
}

export const LanguageModal: React.FC<LanguageModalProps> = ({
  isOpen,
  onClose,
  language,
  onLanguageChange,
}) => {
  const [search, setSearch] = useState("");

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        (l.region && l.region.toLowerCase().includes(q)),
    );
  }, [search]);

  const handleSelect = (code: string) => {
    onLanguageChange(code);
    setSearch("");
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-md rounded-[28px] border-t border-border bg-card p-6 sm:p-8 shadow-2xl animate-in fade-in sm:zoom-in-95 duration-200">
        <DialogTitle className="text-xl font-bold text-foreground tracking-tight mb-1">
          Choose your language
        </DialogTitle>
        <p className="text-sm font-semibold text-muted-foreground mb-4">
          Translate Hangaut into your preferred language. Your choice is saved automatically.
        </p>

        <div className="relative mb-4">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search language (e.g. French, Yoruba, Spanish...)"
            className="w-full rounded-2xl border border-border/80 bg-muted/40 pl-10 pr-4 py-2.5 text-sm text-foreground outline-none focus:border-purple-950 dark:focus:border-purple-600 focus:bg-card"
          />
        </div>

        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {filteredLanguages.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No matching language found.
            </p>
          ) : (
            filteredLanguages.map((lang) => {
              const isActive = lang.code === language;
              return (
                <button
                  key={lang.code}
                  type="button"
                  translate="no"
                  onClick={() => handleSelect(lang.code)}
                  className={`notranslate w-full flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition-[border-color,background-color,transform] duration-160 ease-out active:scale-97 cursor-pointer ${
                    isActive
                      ? "border-purple-950 dark:border-purple-600 bg-purple-950/5 dark:bg-purple-800/10"
                      : "border-border/80 bg-card hover:bg-muted"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-foreground">
                      {lang.name}
                    </span>
                    <span className="block text-xs font-medium text-muted-foreground">
                      {lang.nativeName}
                      {lang.region ? ` · ${lang.region}` : ""}
                    </span>
                  </span>
                  <span className="text-xs font-bold text-muted-foreground shrink-0 ml-3">
                    {isActive ? "Current" : "Select"}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
