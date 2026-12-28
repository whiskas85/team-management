/** Il server di posta ci mette un secondo: intanto si dice cosa sta succedendo. */
export default function Attesa() {
  return (
    <p role="status" className="py-16 text-center text-sm text-muted">
      Leggo la posta…
    </p>
  );
}
