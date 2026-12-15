-- O For Haircut — salon queue schema (idempotent)

create table if not exists salon_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  created_at timestamptz not null default now()
);
create index if not exists salon_customers_phone_idx on salon_customers (phone);

create table if not exists salon_barbers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists salon_bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references salon_customers (id),
  booking_date date not null,
  queue_number integer not null,
  assigned_barber_id uuid references salon_barbers (id),
  status text not null default 'waiting'
    check (status in ('waiting', 'in_service', 'completed', 'skipped', 'cancelled')),
  estimated_start_time timestamptz,
  scheduled_for timestamptz,
  booked_at timestamptz not null default now(),
  service_started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  constraint salon_bookings_unique_queue unique (booking_date, queue_number)
);
create index if not exists salon_bookings_date_idx on salon_bookings (booking_date);
create index if not exists salon_bookings_barber_idx on salon_bookings (assigned_barber_id, booking_date);

-- migration for existing databases: appointment slot chosen by the customer
alter table salon_bookings add column if not exists scheduled_for timestamptz;

create table if not exists salon_settings (
  id integer primary key default 1,
  opening_time time not null default '08:00',
  booking_start_time time not null default '09:00',
  closing_time time not null default '00:00',
  default_service_duration integer not null default 30,
  booking_enabled boolean not null default true,
  salon_timezone text not null default 'Asia/Dhaka',
  queue_closed boolean not null default false,
  constraint salon_settings_single check (id = 1)
);

insert into salon_settings (id) values (1) on conflict (id) do nothing;

-- Three default barbers, seeded only when the table is empty
insert into salon_barbers (name, is_active)
select v.name, true
from (values ('Barber 1'), ('Barber 2'), ('Barber 3')) as v(name)
where not exists (select 1 from salon_barbers);
