"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  errorMessage,
  getShares,
  revokeShare,
  type SavedPlace,
  sharePlace,
} from "@/lib/api";
import { Dialog } from "./Dialog";

export function ShareDialog({
  place,
  onClose,
}: {
  place: SavedPlace;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const queryKey = ["shares", place.id];
  const shares = useQuery({ queryKey, queryFn: () => getShares(place.id) });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const share = useMutation({
    mutationFn: () => sharePlace(place.id, username.trim()),
    onSuccess: () => {
      setUsername("");
      return refresh();
    },
  });
  const revoke = useMutation({ mutationFn: revokeShare, onSuccess: refresh });
  const error = share.error ?? revoke.error ?? shares.error;

  return (
    <Dialog title={`Share ${place.name}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          share.mutate();
        }}
      >
        <label htmlFor="share-with" className="mb-1.5 block">
          Their username
        </label>
        <div className="flex gap-2">
          <input
            id="share-with"
            className="field"
            autoComplete="off"
            autoCapitalize="none"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <button
            type="submit"
            disabled={share.isPending}
            className="btn btn-primary"
          >
            Share
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-alarm">
          {errorMessage(error)}
        </p>
      )}
      {shares.data && shares.data.length > 0 && (
        <>
          <h3 className="mt-6 mb-1 text-soft">Shared with</h3>
          <ul>
            {shares.data.map(({ id, sharedWithUsername }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-3 border-t border-line py-2"
              >
                <span className="truncate">{sharedWithUsername}</span>
                <button
                  type="button"
                  onClick={() => revoke.mutate(id)}
                  className="btn btn-quiet px-3! py-1! text-sm"
                >
                  Stop sharing
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
