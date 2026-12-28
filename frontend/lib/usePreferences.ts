import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { errorMessage, getPreferences, savePreferences } from "./api";
import { createStored, session } from "./session";
import type { Preferences } from "./units";

const METRIC: Preferences = {
  temperatureUnit: "CELSIUS",
  windSpeedUnit: "KMH",
  use24Hour: true,
};
const US: Preferences = {
  temperatureUnit: "FAHRENHEIT",
  windSpeedUnit: "MPH",
  use24Hour: false,
};

const guestPreferences = createStored<Preferences>("weathercast.units");

/** Units for the signed-in user, or for this browser when signed out. */
export function usePreferences() {
  const queryClient = useQueryClient();
  const user = session.useValue()?.user;
  const local = guestPreferences.useValue();
  const key = ["preferences", user?.id];

  const remote = useQuery({
    queryKey: key,
    queryFn: getPreferences,
    enabled: Boolean(user),
  });

  const save = useMutation({
    mutationFn: savePreferences,
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Preferences>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, ...change });
      return { previous };
    },
    onError: (error, _change, context) => {
      queryClient.setQueryData(key, context?.previous);
      toast(errorMessage(error));
    },
  });

  const fallback =
    local ?? (local === null && navigator.language === "en-US" ? US : METRIC);
  const preferences: Preferences = (user && remote.data) || fallback;

  return {
    preferences,
    update(change: Partial<Preferences>) {
      // Also kept locally, so the right units show before the account has loaded.
      guestPreferences.set({
        temperatureUnit: preferences.temperatureUnit,
        windSpeedUnit: preferences.windSpeedUnit,
        use24Hour: preferences.use24Hour,
        ...change,
      });
      if (user) save.mutate(change);
    },
  };
}
