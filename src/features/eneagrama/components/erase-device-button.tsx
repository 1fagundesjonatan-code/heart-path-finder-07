import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { eraseDevice } from "../content";

type Props = {
  /** O resultado já está guardado no servidor (muda só o texto de aviso). */
  isSaved: boolean;
  onErase: () => void;
};

/** "Apagar deste aparelho": limpa o resultado do localStorage depois de confirmar. */
export function EraseDeviceButton({ isSaved, onErase }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="min-h-11 rounded-full px-4 py-3 text-sm underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          {eraseDevice.action}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{eraseDevice.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {isSaved ? eraseDevice.saved : eraseDevice.unsaved}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{eraseDevice.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onErase}>{eraseDevice.confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
