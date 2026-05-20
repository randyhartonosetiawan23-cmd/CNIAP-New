# [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added src-address option support to simulate/test connection from client IP subnet
# REASON  : User requested testing API fetch specifically from a client/interface source IP (e.g. 10.10.18.8)
# IMPACT  : none (scratch/utility script compatibility)
# REF     : none

# MikroTik RouterOS script for testing CNIAP API via /tool fetch
# Compatible with RouterOS v6 and v7

:local apiHost "acc.politala.ac.id"
:local apiPath "/api/public/portal/user/check?username=test"
:local apiUrl ("https://" . $apiHost . $apiPath)
:local fileName "api_test_result.json"
# Set this to the specific client IP or interface IP you want to test from (e.g. "10.10.18.8")
# Leave empty "" to use the default outgoing routing IP
:local srcIp "10.10.18.8"

:put ("=== Testing API Connection to " . $apiUrl . " ===")

:do {
    # Perform /tool fetch with optional src-address
    :if ($srcIp != "") do={
        /tool fetch url=$apiUrl keep-result=yes dst-path=$fileName check-certificate=no src-address=$srcIp
    } else={
        /tool fetch url=$apiUrl keep-result=yes dst-path=$fileName check-certificate=no
    }
    
    # Wait for the file to be written
    :delay 2s
    
    # Read the file contents
    :if ([/file find name=$fileName] != "") do={
        :local fileContent [/file get $fileName contents]
        :put "--- Response Status: SUCCESS ---"
        :put "Response Content:"
        :put $fileContent
        
        # Clean up the file
        /file remove $fileName
        :put "Temporary file removed."
    } else={
        :put "Error: Response file was not created."
    }
} on-error={
    :put "Error: API connection failed or timed out."
    # Clean up the file if it exists
    :if ([/file find name=$fileName] != "") do={
        /file remove $fileName
    }
}

:put "=== Test Completed ==="
