const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** A reading whose digits roll like an odometer when it changes. */
export function RollingNumber({ value }: { value: string }) {
  const characters = [...value];
  return (
    <span className="inline-flex overflow-hidden pr-[0.08em] leading-none">
      <span className="sr-only">{value}</span>
      {characters.map((character, i) => {
        // Counted from the right, so the units stay the units as the number grows.
        const key = characters.length - i;
        if (!/\d/.test(character))
          return (
            <span key={`${key}${character}`} aria-hidden>
              {character}
            </span>
          );
        return (
          <span key={key} aria-hidden className="inline-block h-[1em]">
            <span
              className="glide block"
              style={{ transform: `translateY(-${character}em)` }}
            >
              {DIGITS.map((digit) => (
                <span key={digit} className="block h-[1em]">
                  {digit}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
