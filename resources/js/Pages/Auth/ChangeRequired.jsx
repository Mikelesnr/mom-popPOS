import { useForm } from "@inertiajs/react";
import InputError from "@/Components/InputError";
import InputLabel from "@/Components/InputLabel";
import PrimaryButton from "@/Components/PrimaryButton";
import TextInput from "@/Components/TextInput";
import GuestLayout from "@/Layouts/GuestLayout";
import { Head } from "@inertiajs/react";

export default function ChangeRequired({ email }) {
    const { data, setData, put, processing, errors, reset } = useForm({
        current_password: "",
        password: "",
        password_confirmation: "",
    });

    const submit = (e) => {
        e.preventDefault();
        put(route("password.change-required.store"), {
            onFinish: () => reset("current_password", "password", "password_confirmation"),
        });
    };

    return (
        <GuestLayout>
            <Head title="Set your password" />

            <div className="mb-4 text-sm text-gray-600">
                Welcome to Mom & Pop POS. Before you continue, please set
                your own password. This replaces the temporary password you
                were sent by email.
            </div>

            <form onSubmit={submit}>
                <div className="mt-4">
                    <InputLabel htmlFor="current_password" value="Temporary Password" />
                    <TextInput
                        id="current_password"
                        type="password"
                        value={data.current_password}
                        className="mt-1 block w-full"
                        isFocused={true}
                        onChange={(e) => setData("current_password", e.target.value)}
                        autoComplete="current-password"
                    />
                    <InputError message={errors.current_password} className="mt-2" />
                </div>

                <div className="mt-4">
                    <InputLabel htmlFor="password" value="New Password" />
                    <TextInput
                        id="password"
                        type="password"
                        value={data.password}
                        className="mt-1 block w-full"
                        onChange={(e) => setData("password", e.target.value)}
                        autoComplete="new-password"
                    />
                    <InputError message={errors.password} className="mt-2" />
                </div>

                <div className="mt-4">
                    <InputLabel htmlFor="password_confirmation" value="Confirm New Password" />
                    <TextInput
                        id="password_confirmation"
                        type="password"
                        value={data.password_confirmation}
                        className="mt-1 block w-full"
                        onChange={(e) => setData("password_confirmation", e.target.value)}
                        autoComplete="new-password"
                    />
                    <InputError message={errors.password_confirmation} className="mt-2" />
                </div>

                <div className="mt-4 text-xs text-gray-500">
                    Signed in as <strong>{email}</strong>. If this isn't you,
                    sign out from another tab.
                </div>

                <div className="mt-4 flex items-center justify-end">
                    <PrimaryButton disabled={processing}>Save password</PrimaryButton>
                </div>
            </form>
        </GuestLayout>
    );
}