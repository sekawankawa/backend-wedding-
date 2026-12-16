--
-- PostgreSQL database dump
--

\restrict TRqvnb20twPs1QaiA0cYYdBISwvWViJa1oc41cnxwqYf3wPIfRG1gmQ0g97qtQS

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: booking_code_seq; Type: SEQUENCE; Schema: public; Owner: root
--

CREATE SEQUENCE public.booking_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.booking_code_seq OWNER TO root;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: chatbot_messages; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.chatbot_messages (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    session_id uuid NOT NULL,
    role character varying(20) NOT NULL,
    content text NOT NULL,
    payload jsonb,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.chatbot_messages OWNER TO root;

--
-- Name: chatbot_sessions; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.chatbot_sessions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    user_id uuid NOT NULL,
    plan_id uuid,
    title character varying(150)
);


ALTER TABLE public.chatbot_sessions OWNER TO root;

--
-- Name: conversations; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.conversations (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    last_message_at timestamp without time zone,
    origin_package_id uuid
);


ALTER TABLE public.conversations OWNER TO root;

--
-- Name: deals; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.deals (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_need_id uuid NOT NULL,
    vendor_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    package_id uuid,
    amount numeric(14,2) NOT NULL,
    event_date date NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    responded_at timestamp without time zone,
    confirm_deadline timestamp without time zone,
    confirmed_at timestamp without time zone
);


ALTER TABLE public.deals OWNER TO root;

--
-- Name: device_tokens; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.device_tokens (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    user_id uuid NOT NULL,
    fcm_token character varying(255) NOT NULL,
    platform character varying(20) NOT NULL
);


ALTER TABLE public.device_tokens OWNER TO root;

--
-- Name: document_scans; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.document_scans (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    task_id uuid NOT NULL,
    image_path character varying(255) NOT NULL,
    page_number integer NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.document_scans OWNER TO root;

--
-- Name: document_tasks; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.document_tasks (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    description text,
    due_date date,
    is_done boolean DEFAULT false NOT NULL,
    completed_at timestamp without time zone
);


ALTER TABLE public.document_tasks OWNER TO root;

--
-- Name: messages; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.messages (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    conversation_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    type character varying(20) DEFAULT 'text'::character varying NOT NULL,
    content text,
    attachment_url character varying(255),
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.messages OWNER TO root;

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.notifications (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id uuid NOT NULL,
    type character varying(20) NOT NULL,
    title character varying(150) NOT NULL,
    body text,
    data jsonb,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.notifications OWNER TO root;

--
-- Name: package_items; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.package_items (
    package_id uuid NOT NULL,
    service_item_id uuid NOT NULL
);


ALTER TABLE public.package_items OWNER TO root;

--
-- Name: packages; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.packages (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone,
    vendor_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    description text,
    price numeric(14,2) NOT NULL,
    min_guests integer,
    max_guests integer,
    concept character varying(100),
    is_active boolean DEFAULT true NOT NULL,
    image_url character varying(255),
    price_unit character varying(30) DEFAULT 'paket'::character varying NOT NULL
);


ALTER TABLE public.packages OWNER TO root;

--
-- Name: plan_members; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.plan_members (
    plan_id uuid NOT NULL,
    user_id uuid NOT NULL,
    member_role character varying(20) DEFAULT 'partner'::character varying NOT NULL,
    joined_at timestamp without time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.plan_members OWNER TO root;

--
-- Name: plan_needs; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.plan_needs (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    category_id uuid NOT NULL,
    status character varying(30) DEFAULT 'belum_dipilih'::character varying NOT NULL,
    notes text
);


ALTER TABLE public.plan_needs OWNER TO root;

--
-- Name: receipts; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.receipts (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_need_id uuid NOT NULL,
    deal_id uuid,
    uploaded_by uuid NOT NULL,
    image_path character varying(255) NOT NULL,
    processed_image_path character varying(255),
    ocr_raw_text text,
    ocr_amount numeric(14,2),
    ocr_date date,
    ocr_recipient character varying(150),
    amount numeric(14,2),
    transaction_date date,
    recipient_name character varying(150),
    is_confirmed boolean DEFAULT false NOT NULL,
    validation_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    validation_note text,
    validated_at timestamp without time zone
);


ALTER TABLE public.receipts OWNER TO root;

--
-- Name: reviews; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.reviews (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    vendor_id uuid NOT NULL,
    user_id uuid NOT NULL,
    deal_id uuid NOT NULL,
    rating smallint NOT NULL,
    comment text
);


ALTER TABLE public.reviews OWNER TO root;

--
-- Name: savings_contributions; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.savings_contributions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    goal_id uuid NOT NULL,
    user_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    contributed_at date NOT NULL,
    description character varying(255)
);


ALTER TABLE public.savings_contributions OWNER TO root;

--
-- Name: savings_goals; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.savings_goals (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    target_amount numeric(14,2) NOT NULL,
    use_total_budget boolean DEFAULT false NOT NULL
);


ALTER TABLE public.savings_goals OWNER TO root;

--
-- Name: savings_notes; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.savings_notes (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    goal_id uuid NOT NULL,
    author_id uuid NOT NULL,
    content text NOT NULL
);


ALTER TABLE public.savings_notes OWNER TO root;

--
-- Name: schedules; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.schedules (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    deal_id uuid,
    title character varying(150) NOT NULL,
    description text,
    type character varying(30) DEFAULT 'custom'::character varying NOT NULL,
    source character varying(20) DEFAULT 'manual'::character varying NOT NULL,
    start_at timestamp without time zone NOT NULL,
    end_at timestamp without time zone,
    remind_at timestamp without time zone,
    is_done boolean DEFAULT false NOT NULL,
    created_by uuid
);


ALTER TABLE public.schedules OWNER TO root;

--
-- Name: service_categories; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.service_categories (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    name character varying(100) NOT NULL,
    icon character varying(100),
    sort_order integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.service_categories OWNER TO root;

--
-- Name: service_items; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.service_items (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone,
    vendor_id uuid NOT NULL,
    category_id uuid NOT NULL,
    name character varying(150) NOT NULL,
    description text,
    price numeric(14,2) NOT NULL,
    unit character varying(30),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.service_items OWNER TO root;

--
-- Name: tasks; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.tasks (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    plan_id uuid NOT NULL,
    title character varying(150) NOT NULL,
    category character varying(50) DEFAULT 'Umum'::character varying NOT NULL,
    due_date date,
    priority character varying(20) DEFAULT 'important'::character varying NOT NULL,
    is_done boolean DEFAULT false NOT NULL,
    completed_at timestamp without time zone
);


ALTER TABLE public.tasks OWNER TO root;

--
-- Name: users; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.users (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone,
    name character varying(150) NOT NULL,
    email character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    phone character varying(20),
    role character varying(20) DEFAULT 'user'::character varying NOT NULL,
    refresh_token_hash character varying(255),
    is_active boolean DEFAULT true NOT NULL,
    nickname character varying(50),
    avatar_url character varying(255),
    birth_date date,
    gender character varying(10),
    city character varying(100),
    province character varying(100),
    terms_accepted_at timestamp without time zone,
    password_reset_hash character varying(64),
    password_reset_expires_at timestamp without time zone
);


ALTER TABLE public.users OWNER TO root;

--
-- Name: vendors; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.vendors (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone,
    user_id uuid NOT NULL,
    store_name character varying(150) NOT NULL,
    description text,
    phone character varying(20) NOT NULL,
    address text NOT NULL,
    city character varying(100) NOT NULL,
    logo_url character varying(255),
    rating_avg numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    review_count integer DEFAULT 0 NOT NULL,
    verification_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    rejection_reason text,
    verified_at timestamp without time zone,
    verified_by uuid
);


ALTER TABLE public.vendors OWNER TO root;

--
-- Name: wedding_plans; Type: TABLE; Schema: public; Owner: root
--

CREATE TABLE public.wedding_plans (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    deleted_at timestamp without time zone,
    title character varying(150) NOT NULL,
    wedding_date date,
    total_budget numeric(14,2) DEFAULT '0'::numeric NOT NULL,
    guest_count integer,
    venue_type character varying(50),
    concept character varying(100),
    city character varying(100)
);


ALTER TABLE public.wedding_plans OWNER TO root;

--
-- Data for Name: chatbot_messages; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.chatbot_messages (id, session_id, role, content, payload, created_at) FROM stdin;
\.


--
-- Data for Name: chatbot_sessions; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.chatbot_sessions (id, created_at, updated_at, user_id, plan_id, title) FROM stdin;
\.


--
-- Data for Name: conversations; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.conversations (id, created_at, updated_at, plan_id, vendor_id, last_message_at, origin_package_id) FROM stdin;
\.


--
-- Data for Name: deals; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.deals (id, created_at, updated_at, plan_need_id, vendor_id, conversation_id, package_id, amount, event_date, status, responded_at, confirm_deadline, confirmed_at) FROM stdin;
\.


--
-- Data for Name: device_tokens; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.device_tokens (id, created_at, updated_at, user_id, fcm_token, platform) FROM stdin;
\.


--
-- Data for Name: document_scans; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.document_scans (id, task_id, image_path, page_number, created_at) FROM stdin;
\.


--
-- Data for Name: document_tasks; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.document_tasks (id, created_at, updated_at, plan_id, title, description, due_date, is_done, completed_at) FROM stdin;
\.


--
-- Data for Name: messages; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.messages (id, conversation_id, sender_id, type, content, attachment_url, is_read, created_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.notifications (id, user_id, type, title, body, data, is_read, created_at) FROM stdin;
\.


--
-- Data for Name: package_items; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.package_items (package_id, service_item_id) FROM stdin;
\.


--
-- Data for Name: packages; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.packages (id, created_at, updated_at, deleted_at, vendor_id, name, description, price, min_guests, max_guests, concept, is_active, image_url, price_unit) FROM stdin;
\.


--
-- Data for Name: plan_members; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.plan_members (plan_id, user_id, member_role, joined_at) FROM stdin;
\.


--
-- Data for Name: plan_needs; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.plan_needs (id, created_at, updated_at, plan_id, category_id, status, notes) FROM stdin;
\.


--
-- Data for Name: receipts; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.receipts (id, created_at, updated_at, plan_need_id, deal_id, uploaded_by, image_path, processed_image_path, ocr_raw_text, ocr_amount, ocr_date, ocr_recipient, amount, transaction_date, recipient_name, is_confirmed, validation_status, validation_note, validated_at) FROM stdin;
\.


--
-- Data for Name: reviews; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.reviews (id, created_at, updated_at, vendor_id, user_id, deal_id, rating, comment) FROM stdin;
\.


--
-- Data for Name: savings_contributions; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.savings_contributions (id, created_at, updated_at, goal_id, user_id, amount, contributed_at, description) FROM stdin;
\.


--
-- Data for Name: savings_goals; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.savings_goals (id, created_at, updated_at, plan_id, title, target_amount, use_total_budget) FROM stdin;
\.


--
-- Data for Name: savings_notes; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.savings_notes (id, created_at, updated_at, goal_id, author_id, content) FROM stdin;
\.


--
-- Data for Name: schedules; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.schedules (id, created_at, updated_at, plan_id, deal_id, title, description, type, source, start_at, end_at, remind_at, is_done, created_by) FROM stdin;
\.


--
-- Data for Name: service_categories; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.service_categories (id, created_at, updated_at, name, icon, sort_order) FROM stdin;
\.


--
-- Data for Name: service_items; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.service_items (id, created_at, updated_at, deleted_at, vendor_id, category_id, name, description, price, unit, is_active) FROM stdin;
\.


--
-- Data for Name: tasks; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.tasks (id, created_at, updated_at, plan_id, title, category, due_date, priority, is_done, completed_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.users (id, created_at, updated_at, deleted_at, name, email, password_hash, phone, role, refresh_token_hash, is_active, nickname, avatar_url, birth_date, gender, city, province, terms_accepted_at, password_reset_hash, password_reset_expires_at) FROM stdin;
067318ba-0a74-4d6c-8cb8-f55df2e4d873	2026-11-30 05:44:50.510759	2026-12-05 02:57:26.886243	\N	Ayu sef	ayusef@gmail.com	$2b$10$d59L9YGZTDgvZxLWQ9yzqOjtBk3XaCgxb401xZ3qqXeQdI2cD1EMq	\N	user	6968ad8a4d74655c6413a721e736fc33ed95ba85bb2d65a327a24460aef8c083	t	\N	\N	\N	\N	\N	\N	2026-11-30 12:44:50.474	\N	\N
\.


--
-- Data for Name: vendors; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.vendors (id, created_at, updated_at, deleted_at, user_id, store_name, description, phone, address, city, logo_url, rating_avg, review_count, verification_status, rejection_reason, verified_at, verified_by) FROM stdin;
\.


--
-- Data for Name: wedding_plans; Type: TABLE DATA; Schema: public; Owner: root
--

COPY public.wedding_plans (id, created_at, updated_at, deleted_at, title, wedding_date, total_budget, guest_count, venue_type, concept, city) FROM stdin;
\.


--
-- Name: booking_code_seq; Type: SEQUENCE SET; Schema: public; Owner: root
--

SELECT pg_catalog.setval('public.booking_code_seq', 1, false);


--
-- Name: plan_needs PK_01550f2f97ae084e1393b0ea991; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_needs
    ADD CONSTRAINT "PK_01550f2f97ae084e1393b0ea991" PRIMARY KEY (id);


--
-- Name: packages PK_020801f620e21f943ead9311c98; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.packages
    ADD CONSTRAINT "PK_020801f620e21f943ead9311c98" PRIMARY KEY (id);


--
-- Name: document_tasks PK_1455ed9d4786e7ed823eac237eb; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.document_tasks
    ADD CONSTRAINT "PK_1455ed9d4786e7ed823eac237eb" PRIMARY KEY (id);


--
-- Name: messages PK_18325f38ae6de43878487eff986; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY (id);


--
-- Name: reviews PK_231ae565c273ee700b283f15c1d; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY (id);


--
-- Name: savings_contributions PK_2df255cb0de0da5d8e9c9d2a3a7; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_contributions
    ADD CONSTRAINT "PK_2df255cb0de0da5d8e9c9d2a3a7" PRIMARY KEY (id);


--
-- Name: plan_members PK_48bf4b3c484b380cd1193d68ef7; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_members
    ADD CONSTRAINT "PK_48bf4b3c484b380cd1193d68ef7" PRIMARY KEY (plan_id, user_id);


--
-- Name: savings_goals PK_4f1e133521cfbf2b4252bd8f09d; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_goals
    ADD CONSTRAINT "PK_4f1e133521cfbf2b4252bd8f09d" PRIMARY KEY (id);


--
-- Name: receipts PK_5e8182d7c29e023da6e1ff33bfe; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT "PK_5e8182d7c29e023da6e1ff33bfe" PRIMARY KEY (id);


--
-- Name: notifications PK_6a72c3c0f683f6462415e653c3a; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY (id);


--
-- Name: savings_notes PK_7014e6f10f87215fa29d0642648; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_notes
    ADD CONSTRAINT "PK_7014e6f10f87215fa29d0642648" PRIMARY KEY (id);


--
-- Name: service_items PK_7383c18e3c8e4956860b117728a; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.service_items
    ADD CONSTRAINT "PK_7383c18e3c8e4956860b117728a" PRIMARY KEY (id);


--
-- Name: schedules PK_7e33fc2ea755a5765e3564e66dd; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT "PK_7e33fc2ea755a5765e3564e66dd" PRIMARY KEY (id);


--
-- Name: device_tokens PK_84700be257607cfb1f9dc2e52c3; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.device_tokens
    ADD CONSTRAINT "PK_84700be257607cfb1f9dc2e52c3" PRIMARY KEY (id);


--
-- Name: document_scans PK_8c16d4c15457e349caf012609cd; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.document_scans
    ADD CONSTRAINT "PK_8c16d4c15457e349caf012609cd" PRIMARY KEY (id);


--
-- Name: deals PK_8c66f03b250f613ff8615940b4b; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT "PK_8c66f03b250f613ff8615940b4b" PRIMARY KEY (id);


--
-- Name: tasks PK_8d12ff38fcc62aaba2cab748772; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY (id);


--
-- Name: wedding_plans PK_999676ad6a51b8c8f903f78aeaa; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.wedding_plans
    ADD CONSTRAINT "PK_999676ad6a51b8c8f903f78aeaa" PRIMARY KEY (id);


--
-- Name: vendors PK_9c956c9797edfae5c6ddacc4e6e; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT "PK_9c956c9797edfae5c6ddacc4e6e" PRIMARY KEY (id);


--
-- Name: users PK_a3ffb1c0c8416b9fc6f907b7433; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY (id);


--
-- Name: package_items PK_caa20b0a9222c3693c78ff3da01; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.package_items
    ADD CONSTRAINT "PK_caa20b0a9222c3693c78ff3da01" PRIMARY KEY (package_id, service_item_id);


--
-- Name: chatbot_sessions PK_cceaa5ac7326e15858987f9dde9; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.chatbot_sessions
    ADD CONSTRAINT "PK_cceaa5ac7326e15858987f9dde9" PRIMARY KEY (id);


--
-- Name: conversations PK_ee34f4f7ced4ec8681f26bf04ef; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY (id);


--
-- Name: chatbot_messages PK_fa71cffb10870b351cfad908cfc; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.chatbot_messages
    ADD CONSTRAINT "PK_fa71cffb10870b351cfad908cfc" PRIMARY KEY (id);


--
-- Name: service_categories PK_fe4da5476c4ffe5aa2d3524ae68; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.service_categories
    ADD CONSTRAINT "PK_fe4da5476c4ffe5aa2d3524ae68" PRIMARY KEY (id);


--
-- Name: device_tokens UQ_52448abf66ece84fb989738c355; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.device_tokens
    ADD CONSTRAINT "UQ_52448abf66ece84fb989738c355" UNIQUE (fcm_token);


--
-- Name: vendors UQ_65b4134d1ddc73872e6abee2c17; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT "UQ_65b4134d1ddc73872e6abee2c17" UNIQUE (user_id);


--
-- Name: service_categories UQ_7ef2e28b495d09a4eb28997c653; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.service_categories
    ADD CONSTRAINT "UQ_7ef2e28b495d09a4eb28997c653" UNIQUE (name);


--
-- Name: users UQ_97672ac88f789774dd47f7c8be3; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE (email);


--
-- Name: conversations uq_conversations_plan_vendor; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT uq_conversations_plan_vendor UNIQUE (plan_id, vendor_id);


--
-- Name: plan_needs uq_plan_needs_plan_category; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_needs
    ADD CONSTRAINT uq_plan_needs_plan_category UNIQUE (plan_id, category_id);


--
-- Name: reviews uq_reviews_deal; Type: CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT uq_reviews_deal UNIQUE (deal_id);


--
-- Name: idx_deals_need_status; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_deals_need_status ON public.deals USING btree (plan_need_id, status);


--
-- Name: idx_deals_vendor_status; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_deals_vendor_status ON public.deals USING btree (vendor_id, status);


--
-- Name: idx_messages_conversation_created; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_messages_conversation_created ON public.messages USING btree (conversation_id, created_at);


--
-- Name: idx_notifications_user_read; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_notifications_user_read ON public.notifications USING btree (user_id, is_read, created_at);


--
-- Name: idx_reviews_vendor_created; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_reviews_vendor_created ON public.reviews USING btree (vendor_id, created_at);


--
-- Name: idx_schedules_plan_start; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_schedules_plan_start ON public.schedules USING btree (plan_id, start_at);


--
-- Name: idx_schedules_remind_at; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_schedules_remind_at ON public.schedules USING btree (remind_at);


--
-- Name: idx_tasks_plan_done_due; Type: INDEX; Schema: public; Owner: root
--

CREATE INDEX idx_tasks_plan_done_due ON public.tasks USING btree (plan_id, is_done, due_date);


--
-- Name: schedules FK_006ee2ab645d26fd9a082cedca0; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT "FK_006ee2ab645d26fd9a082cedca0" FOREIGN KEY (deal_id) REFERENCES public.deals(id) ON DELETE CASCADE;


--
-- Name: plan_members FK_0988507c7613213b91d32be82f5; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_members
    ADD CONSTRAINT "FK_0988507c7613213b91d32be82f5" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: document_tasks FK_0c5d4ee82d6e2290db911e3c2f8; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.document_tasks
    ADD CONSTRAINT "FK_0c5d4ee82d6e2290db911e3c2f8" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: plan_members FK_112040db3ba25a13a073fbc1b2f; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_members
    ADD CONSTRAINT "FK_112040db3ba25a13a073fbc1b2f" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: chatbot_sessions FK_14009f567a35146a193ff343064; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.chatbot_sessions
    ADD CONSTRAINT "FK_14009f567a35146a193ff343064" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: device_tokens FK_17e1f528b993c6d55def4cf5bea; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.device_tokens
    ADD CONSTRAINT "FK_17e1f528b993c6d55def4cf5bea" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: savings_notes FK_1a6d17128d35d83ef89b47e8670; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_notes
    ADD CONSTRAINT "FK_1a6d17128d35d83ef89b47e8670" FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: packages FK_21b98d7e81619309475f0ccd832; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.packages
    ADD CONSTRAINT "FK_21b98d7e81619309475f0ccd832" FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: messages FK_22133395bd13b970ccd0c34ab22; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT "FK_22133395bd13b970ccd0c34ab22" FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: plan_needs FK_24dae5613a69c2f3a1832d6190b; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_needs
    ADD CONSTRAINT "FK_24dae5613a69c2f3a1832d6190b" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: document_scans FK_2d97f458c0a7f827a7bddb24328; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.document_scans
    ADD CONSTRAINT "FK_2d97f458c0a7f827a7bddb24328" FOREIGN KEY (task_id) REFERENCES public.document_tasks(id) ON DELETE CASCADE;


--
-- Name: tasks FK_31a280e3d0a129221e614c63125; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT "FK_31a280e3d0a129221e614c63125" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: receipts FK_3b24b6573e63d4dbe4d1492fcf5; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT "FK_3b24b6573e63d4dbe4d1492fcf5" FOREIGN KEY (plan_need_id) REFERENCES public.plan_needs(id) ON DELETE RESTRICT;


--
-- Name: messages FK_3bc55a7c3f9ed54b520bb5cfe23; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT "FK_3bc55a7c3f9ed54b520bb5cfe23" FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: conversations FK_3cfa4e977122b69701d1ccc2b74; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT "FK_3cfa4e977122b69701d1ccc2b74" FOREIGN KEY (origin_package_id) REFERENCES public.packages(id) ON DELETE SET NULL;


--
-- Name: receipts FK_4812d1aae7644a0b9a4bcf6a9eb; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT "FK_4812d1aae7644a0b9a4bcf6a9eb" FOREIGN KEY (deal_id) REFERENCES public.deals(id) ON DELETE SET NULL;


--
-- Name: package_items FK_4af1566b499be54342efb0b96c1; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.package_items
    ADD CONSTRAINT "FK_4af1566b499be54342efb0b96c1" FOREIGN KEY (package_id) REFERENCES public.packages(id) ON DELETE CASCADE;


--
-- Name: deals FK_4cad2c8924954b360a188c3e6d6; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT "FK_4cad2c8924954b360a188c3e6d6" FOREIGN KEY (package_id) REFERENCES public.packages(id) ON DELETE SET NULL;


--
-- Name: reviews FK_4df25cb31458103d57cfc40bc30; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT "FK_4df25cb31458103d57cfc40bc30" FOREIGN KEY (deal_id) REFERENCES public.deals(id) ON DELETE CASCADE;


--
-- Name: savings_notes FK_500fb644eeefd49000b4e7c98d4; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_notes
    ADD CONSTRAINT "FK_500fb644eeefd49000b4e7c98d4" FOREIGN KEY (goal_id) REFERENCES public.savings_goals(id) ON DELETE CASCADE;


--
-- Name: service_items FK_5d387faa15470d0ded3692e83ea; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.service_items
    ADD CONSTRAINT "FK_5d387faa15470d0ded3692e83ea" FOREIGN KEY (category_id) REFERENCES public.service_categories(id) ON DELETE RESTRICT;


--
-- Name: savings_contributions FK_5d6691cecbfc1fa95992285a3e4; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_contributions
    ADD CONSTRAINT "FK_5d6691cecbfc1fa95992285a3e4" FOREIGN KEY (goal_id) REFERENCES public.savings_goals(id) ON DELETE CASCADE;


--
-- Name: vendors FK_65b4134d1ddc73872e6abee2c17; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT "FK_65b4134d1ddc73872e6abee2c17" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: conversations FK_6bdac49ab0bb6cbe6e4c240cc51; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT "FK_6bdac49ab0bb6cbe6e4c240cc51" FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: reviews FK_728447781a30bc3fcfe5c2f1cdf; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT "FK_728447781a30bc3fcfe5c2f1cdf" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: vendors FK_78afa1be66b2c519c7ffdacc99d; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.vendors
    ADD CONSTRAINT "FK_78afa1be66b2c519c7ffdacc99d" FOREIGN KEY (verified_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: savings_goals FK_7b19e9b2dee6336b83d7e40be71; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_goals
    ADD CONSTRAINT "FK_7b19e9b2dee6336b83d7e40be71" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: package_items FK_7d7fab3a2d1dd778e9a46d3f36d; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.package_items
    ADD CONSTRAINT "FK_7d7fab3a2d1dd778e9a46d3f36d" FOREIGN KEY (service_item_id) REFERENCES public.service_items(id) ON DELETE RESTRICT;


--
-- Name: service_items FK_999790f0bd055f96671a3ada0d2; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.service_items
    ADD CONSTRAINT "FK_999790f0bd055f96671a3ada0d2" FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: receipts FK_9a596b9ead4988c759da0068fd9; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT "FK_9a596b9ead4988c759da0068fd9" FOREIGN KEY (uploaded_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: notifications FK_9a8a82462cab47c73d25f49261f; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: reviews FK_9ac2c42bb939e88ca13e0c6b288; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT "FK_9ac2c42bb939e88ca13e0c6b288" FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE CASCADE;


--
-- Name: conversations FK_9b4bbe214d440be9d0b338045d3; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT "FK_9b4bbe214d440be9d0b338045d3" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: chatbot_sessions FK_a623554f9d440210622c16e70e6; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.chatbot_sessions
    ADD CONSTRAINT "FK_a623554f9d440210622c16e70e6" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE SET NULL;


--
-- Name: savings_contributions FK_b9f14a718fc42a98c44c1af0a46; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.savings_contributions
    ADD CONSTRAINT "FK_b9f14a718fc42a98c44c1af0a46" FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: deals FK_c4c25bc0762f21028960e44f85d; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT "FK_c4c25bc0762f21028960e44f85d" FOREIGN KEY (plan_need_id) REFERENCES public.plan_needs(id) ON DELETE RESTRICT;


--
-- Name: schedules FK_c586acbf0fb865568c014a7a0b0; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT "FK_c586acbf0fb865568c014a7a0b0" FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: chatbot_messages FK_c9f574b27886366ff2c39dcf797; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.chatbot_messages
    ADD CONSTRAINT "FK_c9f574b27886366ff2c39dcf797" FOREIGN KEY (session_id) REFERENCES public.chatbot_sessions(id) ON DELETE CASCADE;


--
-- Name: deals FK_cc76947e2eabc2041020c55ed2d; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT "FK_cc76947e2eabc2041020c55ed2d" FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE RESTRICT;


--
-- Name: schedules FK_d09436cc35110ef81616e3899cc; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT "FK_d09436cc35110ef81616e3899cc" FOREIGN KEY (plan_id) REFERENCES public.wedding_plans(id) ON DELETE CASCADE;


--
-- Name: plan_needs FK_ecb27777656a2c13c9a0608c81b; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.plan_needs
    ADD CONSTRAINT "FK_ecb27777656a2c13c9a0608c81b" FOREIGN KEY (category_id) REFERENCES public.service_categories(id) ON DELETE RESTRICT;


--
-- Name: deals FK_ef59761f0847d1572ff97e5f975; Type: FK CONSTRAINT; Schema: public; Owner: root
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT "FK_ef59761f0847d1572ff97e5f975" FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict TRqvnb20twPs1QaiA0cYYdBISwvWViJa1oc41cnxwqYf3wPIfRG1gmQ0g97qtQS

