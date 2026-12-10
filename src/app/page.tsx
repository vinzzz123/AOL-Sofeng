export default function HomePage() {
  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: '0 16px', fontFamily: 'system-ui, sans-serif' }}>
      <h1>LaporRW API &amp; Fondasi Backend (Tahap 1)</h1>
      <p>
        Backend kontrak Day 1, migrasi Supabase/PostGIS, autentikasi Warga &amp; Staff,
        validasi upload media, dan API publik sudah siap digunakan oleh frontend dan modul AI.
      </p>
      <ul>
        <li><code>GET /api/kasus</code> - Daftar kasus publik dengan filter dan paginasi</li>
        <li><code>GET /api/kasus/[id]</code> - Detail kasus dan timeline publik bebas PII</li>
        <li><code>POST /api/laporan</code> - Kirim laporan kerusakan baru (Warga)</li>
        <li><code>GET /api/me/laporan</code> - Daftar laporan milik warga login</li>
      </ul>
    </main>
  );
}
